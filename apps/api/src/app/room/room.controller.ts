import { Controller, Post } from '@nestjs/common';
import type { CreateRoomResponse } from '@similart/shared-types';
import { RoomService } from './room.service';

@Controller('rooms')
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  @Post()
  createRoom(): Promise<CreateRoomResponse> {
    return this.roomService.createRoom();
  }
}
