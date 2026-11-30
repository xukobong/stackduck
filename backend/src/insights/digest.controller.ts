import { Body, Controller, Delete, Get, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsString } from 'class-validator';
import { CHAT_CHANNELS, type ChatChannel } from '../alerts/channels';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DigestService } from './digest.service';

type Req = { user: { userId: string } };

class DigestChatDto {
  @IsIn(CHAT_CHANNELS) channel!: ChatChannel;
  @IsString() target!: string;
}

@Controller('v1/digest')
@UseGuards(JwtAuthGuard)
export class DigestController {
  constructor(private readonly digests: DigestService) {}

  /** The digest as it would be sent right now — powers the in-app "What changed" panel. */
  @Get()
  preview(@Req() req: Req, @Query('period') period?: string) {
    return this.digests.preview(req.user.userId, period === 'daily' || period === 'weekly' ? period : undefined);
  }

  /** Sends the digest to the signed-in user's own address, now. */
  @Post('send-test')
  @Throttle({ default: { ttl: 3_600_000, limit: 5 } })
  sendTest(@Req() req: Req) {
    return this.digests.sendTestFor(req.user.userId);
  }

  /** Pro: also deliver the digest to Slack, Discord, or Telegram. Posts a sample on save. */
  @Put('chat')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  setChat(@Req() req: Req, @Body() dto: DigestChatDto) {
    return this.digests.setChat(req.user.userId, dto.channel, dto.target);
  }

  @Delete('chat')
  async clearChat(@Req() req: Req) {
    await this.digests.clearChat(req.user.userId);
    return { ok: true };
  }
}
