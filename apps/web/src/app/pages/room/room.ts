import {
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import type {
  ImageInfo,
  PlayerInfo,
  RoomState,
  RoundResult,
  StrokePoint,
} from '@similart/shared-types';
import {
  drawDot,
  drawLineSegment,
  drawStroke,
  getCanvasPoint,
} from '../../core/canvas-drawing';
import { SessionService } from '../../core/session.service';
import { SocketService } from '../../core/socket.service';

const BRUSH_WIDTH = 6;
const CANVAS_SIZE = 360;

@Component({
  selector: 'app-room',
  imports: [],
  templateUrl: './room.html',
  styleUrl: './room.css',
})
export class Room implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly socket = inject(SocketService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly ownCanvasRef =
    viewChild<ElementRef<HTMLCanvasElement>>('ownCanvas');

  readonly canvasSize = CANVAS_SIZE;
  readonly roomCode = signal('');
  readonly roomState = signal<RoomState | null>(null);
  readonly myUserId = signal<string | null>(null);
  readonly roundResult = signal<RoundResult | null>(null);
  readonly errorMessage = signal('');
  readonly selectedColor = signal('#000000');
  readonly hasSubmitted = signal(false);

  readonly isHost = computed(
    () =>
      this.roomState()?.players.find((p) => p.userId === this.myUserId())
        ?.isHost ?? false,
  );
  readonly opponents = computed<PlayerInfo[]>(
    () =>
      this.roomState()?.players.filter(
        (p) => p.userId !== this.myUserId(),
      ) ?? [],
  );
  readonly currentImage = computed<ImageInfo | null>(
    () => this.roomState()?.image ?? null,
  );
  readonly canStart = computed(
    () => (this.roomState()?.players.length ?? 0) >= 2,
  );

  private drawing = false;
  private lastPoint: StrokePoint | null = null;
  private currentStroke: StrokePoint[] = [];
  private currentStrokeId = '';

  ngOnInit(): void {
    const username = this.session.username();
    const code = this.route.snapshot.paramMap.get('code') ?? '';
    this.roomCode.set(code);

    if (!username) {
      this.router.navigate(['/']);
      return;
    }

    this.socket.joined$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ userId }) => this.myUserId.set(userId));

    this.socket.roomState$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ room }) => {
        this.roomState.set(room);
        if (room.status === 'WAITING') {
          this.roundResult.set(null);
          this.hasSubmitted.set(false);
        }
      });

    this.socket.roundStarted$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ image }) => {
        this.selectedColor.set(image.palette[0] ?? '#000000');
        this.hasSubmitted.set(false);
        this.roundResult.set(null);
      });

    this.socket.opponentDrawSegment$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((segment) => {
        const canvas = document.getElementById(
          `opp-canvas-${segment.userId}`,
        );
        const ctx =
          canvas instanceof HTMLCanvasElement
            ? canvas.getContext('2d')
            : null;
        if (!ctx) return;
        drawStroke(ctx, segment.points, segment.color, segment.lineWidth);
      });

    this.socket.roundFinished$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ result }) => this.roundResult.set(result));

    this.socket.error$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((error) => {
        this.errorMessage.set(error.message);
        if (error.code === 'ROOM_NOT_FOUND') {
          this.router.navigate(['/']);
        }
      });

    this.socket.connect();
    this.socket.joinRoom({ code, username });
  }

  ngOnDestroy(): void {
    this.socket.leaveRoom();
    this.socket.disconnect();
  }

  startRound(): void {
    this.socket.startRound();
  }

  playAgain(): void {
    this.socket.playAgain();
  }

  selectColor(color: string): void {
    this.selectedColor.set(color);
  }

  submitDrawing(): void {
    if (this.hasSubmitted()) return;
    const canvas = this.ownCanvasRef()?.nativeElement;
    if (!canvas) return;

    this.socket.submitDrawing({ canvasData: canvas.toDataURL('image/png') });
    this.hasSubmitted.set(true);
  }

  onPointerDown(event: PointerEvent): void {
    if (this.hasSubmitted()) return;
    const canvas = this.ownCanvasRef()?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    const point = getCanvasPoint(canvas, event);
    this.drawing = true;
    this.lastPoint = point;
    this.currentStrokeId = crypto.randomUUID();
    this.currentStroke = [point];
    drawDot(ctx, point, this.selectedColor(), BRUSH_WIDTH);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.drawing || !this.lastPoint) return;
    const canvas = this.ownCanvasRef()?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const point = getCanvasPoint(canvas, event);
    drawLineSegment(ctx, this.lastPoint, point, this.selectedColor(), BRUSH_WIDTH);
    this.currentStroke.push(point);
    this.lastPoint = point;
  }

  onPointerUp(): void {
    if (!this.drawing) return;
    this.drawing = false;
    this.lastPoint = null;

    if (this.currentStroke.length > 0) {
      this.socket.sendDrawSegment({
        strokeId: this.currentStrokeId,
        points: this.currentStroke,
        color: this.selectedColor(),
        lineWidth: BRUSH_WIDTH,
      });
    }
    this.currentStroke = [];
  }
}
