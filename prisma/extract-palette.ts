import sharp from 'sharp';

const SAMPLE_SIZE = 64;
const QUANTIZE_STEP = 24;
const MAX_COLORS = 8;
// clusters smaller than this share of the image are treated as anti-aliasing
// noise and dropped — tuned so a real minor detail (e.g. a stem at ~1.5%)
// survives while a leftover blend-step artifact (~1%) doesn't
const MIN_FREQUENCY_RATIO = 0.012;
// colors this close to each other (RGB Euclidean distance) are merged into one
// cluster — folds the anti-aliasing gradient a rasterized SVG leaves along its
// edges into whichever real color it's blending from/to, instead of each blend
// step fragmenting the top-N ranking with its own near-duplicate entry
const MERGE_DISTANCE = 60;

interface ColorCluster {
  members: [number, number, number][];
  count: number;
  rep: [number, number, number];
}

function toHex(value: number): string {
  return value.toString(16).padStart(2, '0');
}

function quantize(value: number): number {
  return Math.min(255, Math.round(value / QUANTIZE_STEP) * QUANTIZE_STEP);
}

function distance(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

// single-linkage clustering: a color joins the first cluster containing a
// member within MERGE_DISTANCE, so a chain of small blend-steps can pull
// together even when the two ends are far apart from each other
function clusterColors(
  counts: Map<string, number>,
): ColorCluster[] {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const clusters: ColorCluster[] = [];

  for (const [key, count] of sorted) {
    const rgb = key.split(',').map(Number) as [number, number, number];

    let closest: ColorCluster | null = null;
    let closestDistance = Infinity;
    for (const cluster of clusters) {
      for (const member of cluster.members) {
        const d = distance(rgb, member);
        if (d < closestDistance) {
          closestDistance = d;
          closest = cluster;
        }
      }
    }

    if (closest && closestDistance <= MERGE_DISTANCE) {
      closest.members.push(rgb);
      closest.count += count;
    } else {
      clusters.push({ members: [rgb], count, rep: rgb });
    }
  }

  return clusters;
}

// extracts every meaningfully-distinct color in the image — including the
// (usually white) background — so players have the full palette to draw
// with, not just a curated subset of "foreground" colors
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
    const key = `${r},${g},${b}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return clusterColors(counts)
    .filter((cluster) => cluster.count / totalPixels >= MIN_FREQUENCY_RATIO)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_COLORS)
    .map(({ rep: [r, g, b] }) => `#${toHex(r)}${toHex(g)}${toHex(b)}`);
}
