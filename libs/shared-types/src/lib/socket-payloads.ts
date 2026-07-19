import { ImageInfo, RoomState } from './room.types.js';
import { RoundResult } from './game.types.js';
import { DrawSegment } from './draw.types.js';

// client -> server

export interface JoinRoomPayload {
  code: string;
  username: string;
}

export interface SubmitDrawingPayload {
  canvasData: string;
}

export interface ProgressPayload {
  similarityPercent: number;
}

// server -> client

export interface UndoAppliedPayload {
  userId: string;
  strokeId: string;
}

export interface RedoAppliedPayload {
  userId: string;
  segment: DrawSegment;
}

export interface OpponentProgressPayload {
  userId: string;
  similarityPercent: number;
}

export interface JoinedPayload {
  userId: string;
}

export interface RoomStatePayload {
  room: RoomState;
}

export interface RoundStartedPayload {
  image: ImageInfo;
  startedAt: string;
}

export interface RoundFinishedPayload {
  result: RoundResult;
}

export type ErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'INVALID_STATE'
  | 'NOT_HOST'
  | 'NOT_ENOUGH_PLAYERS'
  | 'USERNAME_TAKEN';

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
}
