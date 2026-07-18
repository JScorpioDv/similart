import sharp from 'sharp';

const SAMPLE_SIZE = 64;
const QUANTIZE_STEP = 24;
const MAX_COLORS = 6;
const MIN_FREQUENCY_RATIO = 0.02;

function toHex(value: number): string {
  return value.toString(16).padStart(2, '0');
}

function quantize(value: number): number {
  return Math.min(255, Math.round(value / QUANTIZE_STEP) * QUANTIZE_STEP);
}

export async function extractPalette(imageUrl: string): Promise<string[]> {
  const response = await fetch(imageUrl);
  const buffer = Buffer.from(await response.arrayBuffer());

  const { data } = await sharp(buffer)
    .resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: 'fill' })
    .flatten({ background: '#ffffff' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const counts = new Map<string, number>();
  const totalPixels = data.length / 3;

  for (let i = 0; i < data.length; i += 3) {
    const r = quantize(data[i]);
    const g = quantize(data[i + 1]);
    const b = quantize(data[i + 2]);

    // skip near-white background so it doesn't crowd out the actual artwork colors
    if (r > 240 && g > 240 && b > 240) continue;

    const key = `${r},${g},${b}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count / totalPixels >= MIN_FREQUENCY_RATIO)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_COLORS)
    .map(([key]) => {
      const [r, g, b] = key.split(',').map(Number);
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    });
}
