import { Injectable } from '@angular/core';
import type {
  DrawSegment,
  ErrorPayload,
  JoinedPayload,
  JoinRoomPayload,
  OpponentDrawSegment,
  RoomStatePayload,
  RoundFinishedPayload,
  RoundStartedPayload,
  SubmitDrawingPayload,
} from '@similart/shared-types';
import { SocketEvent } from '@similart/shared-types';
import { fromEvent, Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from './config';

@Injectable({ providedIn: 'root' })
export class SocketService {
  private readonly socket: Socket = io(SOCKET_URL, { autoConnect: false });

  readonly joined$: Observable<JoinedPayload> = fromEvent(
    this.socket,
    SocketEvent.Joined,
  );
  readonly roomState$: Observable<RoomStatePayload> = fromEvent(
    this.socket,
    SocketEvent.RoomState,
  );
  readonly roundStarted$: Observable<RoundStartedPayload> = fromEvent(
    this.socket,
    SocketEvent.RoundStarted,
  );
  readonly opponentDrawSegment$: Observable<OpponentDrawSegment> = fromEvent(
    this.socket,
    SocketEvent.OpponentDrawSegment,
  );
  readonly roundFinished$: Observable<RoundFinishedPayload> = fromEvent(
    this.socket,
    SocketEvent.RoundFinished,
  );
  readonly error$: Observable<ErrorPayload> = fromEvent(
    this.socket,
    SocketEvent.ErrorEvent,
  );

  connect(): void {
    if (!this.socket.connected) this.socket.connect();
  }

  disconnect(): void {
    this.socket.disconnect();
  }

  joinRoom(payload: JoinRoomPayload): void {
    this.socket.emit(SocketEvent.JoinRoom, payload);
  }

  leaveRoom(): void {
    this.socket.emit(SocketEvent.LeaveRoom);
  }

  startRound(): void {
    this.socket.emit(SocketEvent.StartRound);
  }

  sendDrawSegment(segment: DrawSegment): void {
    this.socket.emit(SocketEvent.DrawSegment, segment);
  }

  submitDrawing(payload: SubmitDrawingPayload): void {
    this.socket.emit(SocketEvent.SubmitDrawing, payload);
  }

  playAgain(): void {
    this.socket.emit(SocketEvent.PlayAgain);
  }
}
