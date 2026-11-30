import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProjectAccess } from './project-access';
import { PROJECT_STATUSES, ProjectsService } from './projects.service';

const ENVIRONMENTS = ['production', 'staging', 'development'] as const;
type Req = { user: { userId: string } };

class CreateProjectDto {
  @IsString() name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) stackTags?: string[];
  @IsOptional() @IsString() repoUrl?: string;
  @IsOptional() @IsString() liveUrl?: string;
  @IsOptional() @IsIn(ENVIRONMENTS) environment?: (typeof ENVIRONMENTS)[number];
  @IsOptional() @IsString() notes?: string;
}

class UpdateProjectDto {
  @IsOptional() @IsString() name?: string | null;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsArray() @IsString({ each: true }) stackTags?: string[] | null;
  @IsOptional() @IsString() repoUrl?: string | null;
  @IsOptional() @IsString() liveUrl?: string | null;
  @IsOptional() @IsIn(ENVIRONMENTS) environment?: (typeof ENVIRONMENTS)[number] | null;
  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsIn(PROJECT_STATUSES) status?: (typeof PROJECT_STATUSES)[number];
}

@Controller('v1/projects')
@UseGuards(JwtAuthGuard)
export class ProjectsController {
  constructor(private readonly service: ProjectsService, private readonly access: ProjectAccess) {}

  @Post()
  async create(@Req() req: Req, @Body() dto: CreateProjectDto) {
    return { project: await this.service.create(req.user.userId, dto) };
  }

  /** Enriched list for Portfolio cards. */
  @Get()
  async list(@Req() req: Req, @Query('status') status?: string) {
    return { projects: await this.service.list(req.user.userId, status) };
  }

  @Patch(':projectId')
  async update(@Req() req: Req, @Param('projectId') projectId: string, @Body() dto: UpdateProjectDto) {
    const project = await this.access.owned(req.user.userId, projectId);
    return { project: await this.service.update(project, dto as Record<string, unknown>) };
  }

  @Delete(':projectId')
  async remove(@Req() req: Req, @Param('projectId') projectId: string, @Query('forever') forever?: string) {
    return this.service.remove(await this.access.owned(req.user.userId, projectId), forever === 'true');
  }

  /** Connectors worth adding, inferred from the repo, stack tags, and live URL. */
  @Get(':projectId/suggestions')
  async suggest(@Req() req: Req, @Param('projectId') projectId: string) {
    return this.service.suggestions(req.user.userId, await this.access.owned(req.user.userId, projectId));
  }

  @Get(':projectId')
  async getOne(@Req() req: Req, @Param('projectId') projectId: string) {
    const [summary] = await this.service.summaries([await this.access.owned(req.user.userId, projectId)]);
    return summary;
  }
}
