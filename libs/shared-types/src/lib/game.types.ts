export interface PlayerResult {
  userId: string;
  username: string;
  similarityScore: number;
  canvasData: string;
}

export interface RoundResult {
  winnerId: string;
  referenceImageUrl: string;
  results: PlayerResult[];
}
