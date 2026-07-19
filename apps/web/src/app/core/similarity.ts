import pixelmatch from 'pixelmatch';
import {
  SIMILARITY_COMPARISON_SIZE as SIZE,
  SIMILARITY_THRESHOLD,
  computeSimilarityScore,
} from '@similart/shared-types';

// same comparison size/threshold/formula as SimilarityService on the backend,
// so this live preview tracks the authoritative score computed at submit time
let cachedReference: { url: string; pixels: Uint8ClampedArray } | null = null;

function toComparablePixels(source: CanvasImageSource): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo obtener el contexto 2D del canvas.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(source, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

async function loadReferencePixels(url: string): Promise<Uint8ClampedArray> {
  if (cachedReference?.url === url) return cachedReference.pixels;

  const image = new Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () =>
      reject(new Error(`No se pudo cargar la imagen de referencia: ${url}`));
    image.src = url;
  });

  const pixels = toComparablePixels(image);
  cachedReference = { url, pixels };
  return pixels;
}

export async function compareCanvasToImage(
  canvas: HTMLCanvasElement,
  referenceUrl: string,
): Promise<number> {
  const referencePixels = await loadReferencePixels(referenceUrl);
  const canvasPixels = toComparablePixels(canvas);

  const totalPixels = SIZE * SIZE;
  const diffPixels = pixelmatch(referencePixels, canvasPixels, null, SIZE, SIZE, {
    threshold: SIMILARITY_THRESHOLD,
  });

  return computeSimilarityScore(diffPixels, totalPixels);
}
