import { Body, Controller, Get, Header, Param, Put, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProjectAccess } from './project-access';
import { SharingService } from './sharing.service';

class ShareDto {
  @IsBoolean() enabled!: boolean;
  /** "metricType/key" entries to show publicly (Pro). */
  @IsOptional() @IsArray() @IsString({ each: true }) metrics?: string[];
  /** Hide the "Made with Stackduck" badge (Pro). */
  @IsOptional() @IsBoolean() hideBadge?: boolean;
}

/** Owner side: turn the public page on/off and choose what it shows. */
@Controller('v1/projects/:projectId/share')
@UseGuards(JwtAuthGuard)
export class SharingController {
  constructor(private readonly sharing: SharingService, private readonly access: ProjectAccess) {}

  @Put()
  async update(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string, @Body() dto: ShareDto) {
    return this.sharing.update(await this.access.owned(req.user.userId, projectId), dto);
  }
}

/** Public, unauthenticated status page data. */
@Controller('v1/public')
export class PublicStatusController {
  constructor(private readonly sharing: SharingService) {}

  @Get(':slug')
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  @Header('Cache-Control', 'public, max-age=60')
  status(@Param('slug') slug: string) {
    return this.sharing.publicStatus(slug);
  }
}
