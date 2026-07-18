import { Module } from '@nestjs/common';
import { SimilarityModule } from '../similarity/similarity.module';
import { RoomController } from './room.controller';
import { RoomGateway } from './room.gateway';
import { RoomService } from './room.service';

@Module({
  imports: [SimilarityModule],
  controllers: [RoomController],
  providers: [RoomGateway, RoomService],
})
export class RoomModule {}
