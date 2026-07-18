import { Injectable } from '@nestjs/common';
import type { CreateRoomResponse } from '@similart/shared-types';
import { PrismaService } from '../prisma/prisma.service';

// avoid visually ambiguous characters (0/O, 1/I/L) since codes are typed by hand
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

@Injectable()
export class RoomService {
  constructor(private readonly prisma: PrismaService) {}

  async createRoom(): Promise<CreateRoomResponse> {
    let code: string;
    do {
      code = this.generateCode();
    } while (await this.prisma.room.findUnique({ where: { code } }));

    const room = await this.prisma.room.create({ data: { code } });
    return { code: room.code };
  }

  private generateCode(): string {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return code;
  }
}
