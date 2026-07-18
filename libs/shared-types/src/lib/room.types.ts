export type RoomStatus = 'WAITING' | 'DRAWING' | 'SCORING' | 'FINISHED';

export interface PlayerInfo {
  userId: string;
  username: string;
  isHost: boolean;
}

export interface ImageInfo {
  url: string;
  palette: string[];
}

export interface RoomState {
  code: string;
  status: RoomStatus;
  players: PlayerInfo[];
  image: ImageInfo | null;
}

export interface CreateRoomResponse {
  code: string;
}
