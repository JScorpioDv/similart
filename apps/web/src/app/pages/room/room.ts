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
  DrawSegment,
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
  redrawStrokes,
} from '../../core/canvas-drawing';
import { compareCanvasToImage } from '../../core/similarity';
import { SessionService } from '../../core/session.service';
import { SocketService } from '../../core/socket.service';

const DEFAULT_BRUSH_WIDTH = 6;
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
  readonly minBrushWidth = 2;
  readonly maxBrushWidth = 30;
  readonly roomCode = signal('');
  readonly roomState = signal<RoomState | null>(null);
  readonly myUserId = signal<string | null>(null);
  readonly roundResult = signal<RoundResult | null>(null);
  readonly errorMessage = signal('');
  readonly selectedColor = signal('#000000');
  readonly brushWidth = signal(DEFAULT_BRUSH_WIDTH);
  readonly hasSubmitted = signal(false);
  readonly mySimilarity = signal(0);
  readonly opponentSimilarity = signal(new Map<string, number>());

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
  readonly canUndo = computed(() => {
    this.strokesVersion();
    const id = this.myUserId();
    return !!id && (this.strokesByUser.get(id)?.length ?? 0) > 0;
  });
  readonly canRedo = computed(() => {
    this.redoVersion();
    return this.myRedoStack.length > 0;
  });

  private drawing = false;
  private lastPoint: StrokePoint | null = null;
  private currentStroke: StrokePoint[] = [];
  private currentStrokeId = '';

  // authoritative-per-server stroke history for every player in the room,
  // keyed by userId — lets any canvas (own or a rival's) be fully rebuilt
  // after an undo/redo, not just appended to
  private readonly strokesByUser = new Map<string, DrawSegment[]>();
  private myRedoStack: DrawSegment[] = [];
  private readonly strokesVersion = signal(0);
  private readonly redoVersion = signal(0);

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
          this.resetStrokeState();
        }
      });

    this.socket.roundStarted$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ image }) => {
        this.selectedColor.set(image.palette[0] ?? '#000000');
        this.hasSubmitted.set(false);
        this.roundResult.set(null);
        this.resetStrokeState();
      });

    this.socket.opponentDrawSegment$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((segment) => {
        this.getStrokes(segment.userId).push(segment);
        this.strokesVersion.update((v) => v + 1);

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

    this.socket.undoApplied$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ userId, strokeId }) => this.applyUndo(userId, strokeId));

    this.socket.redoApplied$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ userId, segment }) => this.applyRedo(userId, segment));

    this.socket.opponentProgress$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ userId, similarityPercent }) => {
        const next = new Map(this.opponentSimilarity());
        next.set(userId, similarityPercent);
        this.opponentSimilarity.set(next);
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

  onBrushWidthChange(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.brushWidth.set(value);
  }

  undo(): void {
    if (!this.canUndo() || this.hasSubmitted()) return;
    this.socket.undo();
  }

  redo(): void {
    if (!this.canRedo() || this.hasSubmitted()) return;
    this.socket.redo();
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
    drawDot(ctx, point, this.selectedColor(), this.brushWidth());
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.drawing || !this.lastPoint) return;
    const canvas = this.ownCanvasRef()?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const point = getCanvasPoint(canvas, event);
    drawLineSegment(
      ctx,
      this.lastPoint,
      point,
      this.selectedColor(),
      this.brushWidth(),
    );
    this.currentStroke.push(point);
    this.lastPoint = point;
  }

  onPointerUp(): void {
    if (!this.drawing) return;
    this.drawing = false;
    this.lastPoint = null;

    if (this.currentStroke.length > 0) {
      const segment: DrawSegment = {
        strokeId: this.currentStrokeId,
        points: this.currentStroke,
        color: this.selectedColor(),
        lineWidth: this.brushWidth(),
      };

      const myId = this.myUserId();
      if (myId) this.getStrokes(myId).push(segment);
      this.myRedoStack = [];
      this.redoVersion.update((v) => v + 1);
      this.strokesVersion.update((v) => v + 1);

      this.socket.sendDrawSegment(segment);
      this.refreshMySimilarity();
    }
    this.currentStroke = [];
  }

  private applyUndo(userId: string, strokeId: string): void {
    const strokes = this.strokesByUser.get(userId);
    if (!strokes) return;
    const index = strokes.findIndex((s) => s.strokeId === strokeId);
    if (index === -1) return;

    const [removed] = strokes.splice(index, 1);
    this.strokesVersion.update((v) => v + 1);

    if (userId === this.myUserId()) {
      this.myRedoStack.push(removed);
      this.redoVersion.update((v) => v + 1);
    }

    this.redrawCanvasFor(userId);
    if (userId === this.myUserId()) this.refreshMySimilarity();
  }

  private applyRedo(userId: string, segment: DrawSegment): void {
    this.getStrokes(userId).push(segment);
    this.strokesVersion.update((v) => v + 1);

    if (userId === this.myUserId()) {
      this.myRedoStack.pop();
      this.redoVersion.update((v) => v + 1);
    }

    const canvas = this.getCanvasForUser(userId);
    const ctx = canvas?.getContext('2d');
    if (ctx) drawStroke(ctx, segment.points, segment.color, segment.lineWidth);
    if (userId === this.myUserId()) this.refreshMySimilarity();
  }

  private refreshMySimilarity(): void {
    const canvas = this.ownCanvasRef()?.nativeElement;
    const image = this.currentImage();
    if (!canvas || !image) return;

    compareCanvasToImage(canvas, image.url)
      .then((percent) => {
        this.mySimilarity.set(percent);
        this.socket.sendProgress({ similarityPercent: percent });
      })
      .catch(() => {
        // reference image failed to load/compare — live preview just stays stale
      });
  }

  private redrawCanvasFor(userId: string): void {
    const canvas = this.getCanvasForUser(userId);
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    redrawStrokes(ctx, this.canvasSize, this.strokesByUser.get(userId) ?? []);
  }

  private getCanvasForUser(userId: string): HTMLCanvasElement | null {
    if (userId === this.myUserId()) {
      return this.ownCanvasRef()?.nativeElement ?? null;
    }
    const el = document.getElementById(`opp-canvas-${userId}`);
    return el instanceof HTMLCanvasElement ? el : null;
  }

  private getStrokes(userId: string): DrawSegment[] {
    let strokes = this.strokesByUser.get(userId);
    if (!strokes) {
      strokes = [];
      this.strokesByUser.set(userId, strokes);
    }
    return strokes;
  }

  private resetStrokeState(): void {
    this.strokesByUser.clear();
    this.myRedoStack = [];
    this.strokesVersion.update((v) => v + 1);
    this.redoVersion.update((v) => v + 1);
    this.mySimilarity.set(0);
    this.opponentSimilarity.set(new Map());
  }
}
