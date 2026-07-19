export const SIMILARITY_COMPARISON_SIZE = 256;
export const SIMILARITY_THRESHOLD = 0.1;

export function computeSimilarityScore(
  diffPixels: number,
  totalPixels: number,
): number {
  return Math.round((1 - diffPixels / totalPixels) * 10000) / 100;
}
