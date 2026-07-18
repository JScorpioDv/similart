export interface StrokePoint {
  x: number;
  y: number;
}

export interface DrawSegment {
  strokeId: string;
  points: StrokePoint[];
  color: string;
  lineWidth: number;
}

export interface OpponentDrawSegment extends DrawSegment {
  userId: string;
}
