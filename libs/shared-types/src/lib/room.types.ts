export type RoomStatus = 'WAITING' | 'DRAWING' | 'SCORING' | 'FINISHED';

export interface PlayerInfo {
  userId: string;
  username: string;
  isHost: boolean;
}

export interface RoomState {
  code: string;
  status: RoomStatus;
  players: PlayerInfo[];
  imageUrl: string | null;
}

export interface CreateRoomResponse {
  code: string;
}
