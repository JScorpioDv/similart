export const SocketEvent = {
  // client -> server
  JoinRoom: 'room:join',
  LeaveRoom: 'room:leave',
  StartRound: 'room:start',
  PlayAgain: 'room:replay',
  DrawSegment: 'draw:segment',
  SubmitDrawing: 'draw:submit',
  Undo: 'draw:undo',
  Redo: 'draw:redo',
  Progress: 'draw:progress',

  // server -> client
  Joined: 'room:joined',
  RoomState: 'room:state',
  RoundStarted: 'round:started',
  OpponentDrawSegment: 'draw:opponentSegment',
  RoundFinished: 'round:finished',
  ErrorEvent: 'room:error',
  UndoApplied: 'draw:undoApplied',
  RedoApplied: 'draw:redoApplied',
  OpponentProgress: 'draw:opponentProgress',
} as const;

export type SocketEventName = (typeof SocketEvent)[keyof typeof SocketEvent];
