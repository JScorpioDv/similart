import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SocketEvent } from '@similart/shared-types';
import type {
  DrawSegment,
  ErrorPayload,
  JoinedPayload,
  JoinRoomPayload,
  PlayerInfo,
  ProgressPayload,
  RoomState,
  RoomStatus,
  SubmitDrawingPayload,
} from '@similart/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { SimilarityService } from '../similarity/similarity.service';

interface SocketContext {
  roomId: string;
  roomCode: string;
  userId: string;
}

@WebSocketGateway({ cors: { origin: '*' } })
export class RoomGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RoomGateway.name);
  private readonly sockets = new Map<string, SocketContext>();
  // per-room, per-user stroke history for the current round — enables undo/redo to
  // stay in sync across every client (own canvas + opponents), not just the drawer's
  private readonly strokesByRoom = new Map<string, Map<string, DrawSegment[]>>();
  private readonly redoByRoom = new Map<string, Map<string, DrawSegment[]>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly similarity: SimilarityService,
  ) {}

  @SubscribeMessage(SocketEvent.JoinRoom)
  async onJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    const room = await this.prisma.room.findUnique({
      where: { code: payload.code },
      include: { players: true },
    });

    if (!room) {
      return this.emitError(client, 'ROOM_NOT_FOUND', 'La sala no existe.');
    }
    if (room.status !== 'WAITING') {
      return this.emitError(
        client,
        'INVALID_STATE',
        'La partida ya ha empezado.',
      );
    }

    const isHost = room.players.length === 0;
    const user = await this.prisma.user.create({
      data: { username: payload.username, isGuest: true },
    });
    await this.prisma.roomPlayer.create({
      data: { roomId: room.id, userId: user.id, isHost },
    });

    this.sockets.set(client.id, {
      roomId: room.id,
      roomCode: room.code,
      userId: user.id,
    });
    await client.join(room.code);

    client.emit(SocketEvent.Joined, { userId: user.id } satisfies JoinedPayload);
    this.logger.log(`${payload.username} joined room ${room.code}`);
    await this.broadcastRoomState(room.code);
  }

  @SubscribeMessage(SocketEvent.LeaveRoom)
  async onLeaveRoom(@ConnectedSocket() client: Socket) {
    await this.removePlayer(client);
  }

  @SubscribeMessage(SocketEvent.StartRound)
  async onStartRound(@ConnectedSocket() client: Socket) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    const player = await this.prisma.roomPlayer.findUnique({
      where: { roomId_userId: { roomId: ctx.roomId, userId: ctx.userId } },
    });
    if (!player?.isHost) {
      return this.emitError(
        client,
        'NOT_HOST',
        'Solo el host puede iniciar la partida.',
      );
    }

    const playerCount = await this.prisma.roomPlayer.count({
      where: { roomId: ctx.roomId },
    });
    if (playerCount < 2) {
      return this.emitError(
        client,
        'NOT_ENOUGH_PLAYERS',
        'Se necesitan al menos 2 jugadores para empezar.',
      );
    }

    const imageCount = await this.prisma.image.count();
    if (imageCount === 0) {
      return this.emitError(
        client,
        'INVALID_STATE',
        'No hay imágenes disponibles todavía.',
      );
    }
    const [image] = await this.prisma.image.findMany({
      take: 1,
      skip: Math.floor(Math.random() * imageCount),
    });

    const room = await this.prisma.room.update({
      where: { id: ctx.roomId },
      data: { status: 'DRAWING', imageId: image.id },
    });

    this.strokesByRoom.set(room.code, new Map());
    this.redoByRoom.set(room.code, new Map());

    this.server.to(room.code).emit(SocketEvent.RoundStarted, {
      image: { url: image.url, palette: image.palette },
      startedAt: new Date().toISOString(),
    });
    await this.broadcastRoomState(room.code);
  }

  @SubscribeMessage(SocketEvent.DrawSegment)
  onDrawSegment(
    @ConnectedSocket() client: Socket,
    @MessageBody() segment: DrawSegment,
  ) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    this.getUserStrokes(ctx.roomCode, ctx.userId).push(segment);
    // a fresh stroke invalidates whatever could have been redone
    this.getUserRedo(ctx.roomCode, ctx.userId).length = 0;

    client
      .to(ctx.roomCode)
      .emit(SocketEvent.OpponentDrawSegment, { ...segment, userId: ctx.userId });
  }

  @SubscribeMessage(SocketEvent.Undo)
  onUndo(@ConnectedSocket() client: Socket) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    const strokes = this.getUserStrokes(ctx.roomCode, ctx.userId);
    const removed = strokes.pop();
    if (!removed) return;

    this.getUserRedo(ctx.roomCode, ctx.userId).push(removed);
    this.server.to(ctx.roomCode).emit(SocketEvent.UndoApplied, {
      userId: ctx.userId,
      strokeId: removed.strokeId,
    });
  }

  @SubscribeMessage(SocketEvent.Redo)
  onRedo(@ConnectedSocket() client: Socket) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    const redoStack = this.getUserRedo(ctx.roomCode, ctx.userId);
    const restored = redoStack.pop();
    if (!restored) return;

    this.getUserStrokes(ctx.roomCode, ctx.userId).push(restored);
    this.server.to(ctx.roomCode).emit(SocketEvent.RedoApplied, {
      userId: ctx.userId,
      segment: restored,
    });
  }

  @SubscribeMessage(SocketEvent.Progress)
  onProgress(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ProgressPayload,
  ) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    client.to(ctx.roomCode).emit(SocketEvent.OpponentProgress, {
      userId: ctx.userId,
      similarityPercent: payload.similarityPercent,
    });
  }

  private getUserStrokes(roomCode: string, userId: string): DrawSegment[] {
    let room = this.strokesByRoom.get(roomCode);
    if (!room) {
      room = new Map();
      this.strokesByRoom.set(roomCode, room);
    }
    let strokes = room.get(userId);
    if (!strokes) {
      strokes = [];
      room.set(userId, strokes);
    }
    return strokes;
  }

  private getUserRedo(roomCode: string, userId: string): DrawSegment[] {
    let room = this.redoByRoom.get(roomCode);
    if (!room) {
      room = new Map();
      this.redoByRoom.set(roomCode, room);
    }
    let redo = room.get(userId);
    if (!redo) {
      redo = [];
      room.set(userId, redo);
    }
    return redo;
  }

  @SubscribeMessage(SocketEvent.SubmitDrawing)
  async onSubmitDrawing(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SubmitDrawingPayload,
  ) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    const room = await this.prisma.room.findUnique({
      where: { id: ctx.roomId },
      include: { image: true },
    });
    if (!room?.image) return;

    const similarityScore = await this.similarity.compare(
      room.image.url,
      payload.canvasData,
    );
    await this.prisma.roomPlayer.update({
      where: { roomId_userId: { roomId: ctx.roomId, userId: ctx.userId } },
      data: {
        canvasData: payload.canvasData,
        similarityScore,
      },
    });

    const players = await this.prisma.roomPlayer.findMany({
      where: { roomId: ctx.roomId },
      include: { user: true },
    });
    if (players.some((p) => p.similarityScore === null)) {
      await this.broadcastRoomState(room.code);
      return;
    }

    const results = players.map((p) => ({
      userId: p.userId,
      username: p.user.username,
      similarityScore: p.similarityScore ?? 0,
      canvasData: p.canvasData ?? '',
    }));
    const winner = results.reduce((best, current) =>
      current.similarityScore > best.similarityScore ? current : best,
    );

    await this.prisma.room.update({
      where: { id: room.id },
      data: { status: 'FINISHED' },
    });
    await this.broadcastRoomState(room.code);

    this.server.to(room.code).emit(SocketEvent.RoundFinished, {
      result: {
        winnerId: winner.userId,
        referenceImageUrl: room.image.url,
        results,
      },
    });
  }

  @SubscribeMessage(SocketEvent.PlayAgain)
  async onPlayAgain(@ConnectedSocket() client: Socket) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    const player = await this.prisma.roomPlayer.findUnique({
      where: { roomId_userId: { roomId: ctx.roomId, userId: ctx.userId } },
    });
    if (!player?.isHost) {
      return this.emitError(
        client,
        'NOT_HOST',
        'Solo el host puede volver a jugar.',
      );
    }

    await this.prisma.roomPlayer.updateMany({
      where: { roomId: ctx.roomId },
      data: { canvasData: null, similarityScore: null },
    });
    await this.prisma.room.update({
      where: { id: ctx.roomId },
      data: { status: 'WAITING', imageId: null },
    });

    this.strokesByRoom.delete(ctx.roomCode);
    this.redoByRoom.delete(ctx.roomCode);

    await this.broadcastRoomState(ctx.roomCode);
  }

  async handleDisconnect(client: Socket) {
    await this.removePlayer(client);
  }

  private async removePlayer(client: Socket) {
    const ctx = this.sockets.get(client.id);
    if (!ctx) return;

    this.sockets.delete(client.id);
    client.leave(ctx.roomCode);

    await this.prisma.roomPlayer.deleteMany({
      where: { roomId: ctx.roomId, userId: ctx.userId },
    });

    const remaining = await this.prisma.roomPlayer.count({
      where: { roomId: ctx.roomId },
    });
    if (remaining === 0) {
      await this.prisma.room
        .delete({ where: { id: ctx.roomId } })
        .catch(() => undefined);
      this.strokesByRoom.delete(ctx.roomCode);
      this.redoByRoom.delete(ctx.roomCode);
      return;
    }

    this.strokesByRoom.get(ctx.roomCode)?.delete(ctx.userId);
    this.redoByRoom.get(ctx.roomCode)?.delete(ctx.userId);
    await this.broadcastRoomState(ctx.roomCode);
  }

  private async broadcastRoomState(roomCode: string) {
    const room = await this.prisma.room.findUnique({
      where: { code: roomCode },
      include: { players: { include: { user: true } }, image: true },
    });
    if (!room) return;

    const state: RoomState = {
      code: room.code,
      status: room.status as RoomStatus,
      image: room.image
        ? { url: room.image.url, palette: room.image.palette }
        : null,
      players: room.players.map(
        (p): PlayerInfo => ({
          userId: p.userId,
          username: p.user.username,
          isHost: p.isHost,
        }),
      ),
    };

    this.server.to(room.code).emit(SocketEvent.RoomState, { room: state });
  }

  private emitError(
    client: Socket,
    code: ErrorPayload['code'],
    message: string,
  ) {
    client.emit(SocketEvent.ErrorEvent, { code, message } satisfies ErrorPayload);
  }
}
