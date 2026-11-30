import { Global, Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { err } from '../common/errors';
import { Project } from '../entities/project.entity';

/**
 * The one ownership check every project-scoped route uses. Missing and
 * not-yours both answer 404, so IDs can't be probed for existence.
 */
@Injectable()
export class ProjectAccess {
  constructor(@InjectRepository(Project) private readonly projects: Repository<Project>) {}

  async owned(userId: string, projectId: string): Promise<Project> {
    const p = await this.projects.findOne({ where: { id: projectId } });
    if (!p || p.ownerId !== userId) return err(404, 'not_found', 'Project not found.');
    return p;
  }
}

@Global()
@Module({ imports: [TypeOrmModule.forFeature([Project])], providers: [ProjectAccess], exports: [ProjectAccess] })
export class ProjectAccessModule {}
