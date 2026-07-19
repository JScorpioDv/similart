import type { DrawSegment, StrokePoint } from '@similart/shared-types';

export function getCanvasPoint(
  canvas: HTMLCanvasElement,
  event: PointerEvent,
): StrokePoint {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

export function drawDot(
  ctx: CanvasRenderingContext2D,
  point: StrokePoint,
  color: string,
  lineWidth: number,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(point.x, point.y, lineWidth / 2, 0, Math.PI * 2);
  ctx.fill();
}

export function drawLineSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  color: string,
  lineWidth: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

// renders a full finished stroke (used for segments received from peers)
export function drawStroke(
  ctx: CanvasRenderingContext2D,
  points: StrokePoint[],
  color: string,
  lineWidth: number,
): void {
  if (points.length === 0) return;
  if (points.length === 1) {
    drawDot(ctx, points[0], color, lineWidth);
    return;
  }
  for (let i = 1; i < points.length; i++) {
    drawLineSegment(ctx, points[i - 1], points[i], color, lineWidth);
  }
}

export function clearCanvas(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.clearRect(0, 0, size, size);
}

// rebuilds a canvas from its committed stroke history — used after an
// undo/redo so the visible pixels always match the authoritative stroke list
export function redrawStrokes(
  ctx: CanvasRenderingContext2D,
  size: number,
  strokes: DrawSegment[],
): void {
  clearCanvas(ctx, size);
  for (const stroke of strokes) {
    drawStroke(ctx, stroke.points, stroke.color, stroke.lineWidth);
  }
}
