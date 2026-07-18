import { RoomState } from './room.types.js';
import { RoundResult } from './game.types.js';

// client -> server

export interface JoinRoomPayload {
  code: string;
  username: string;
}

export interface SubmitDrawingPayload {
  canvasData: string;
}

// server -> client

export interface RoomStatePayload {
  room: RoomState;
}

export interface RoundStartedPayload {
  imageUrl: string;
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
