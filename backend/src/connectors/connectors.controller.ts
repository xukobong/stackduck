import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { err } from '../common/errors';
import { ConnectorType } from '../common/types';
import { CredentialsService } from '../credentials/credentials.service';
import { ProjectAccess } from '../projects/project-access';
import { EXTERNAL } from './connectors-registry.service';
import { ConnectorsService } from './connectors.service';
import { SupabaseConnector } from './providers/supabase.connector';
import { ExternalBody, FirebaseBody, StripeBody, SupabaseBody, WebhookBody } from './dto';

const EXTERNAL_SET = new Set<string>(EXTERNAL);
type Req = { user: { userId: string } };

@Controller('v1/projects/:projectId/connectors')
@UseGuards(JwtAuthGuard)
export class ConnectorsController {
  constructor(private readonly service: ConnectorsService, private readonly access: ProjectAccess) {}

  /** Ownership first, then store. */
  private async create(
    req: Req, projectId: string, type: ConnectorType, authType: 'api_key' | 'service_account' | 'none',
    fetchMode: 'poll' | 'push' | 'both', secret: string, pollInterval?: number,
  ) {
    await this.access.owned(req.user.userId, projectId);
    return this.service.create(req.user.userId, projectId, type, authType, fetchMode, secret, pollInterval);
  }

  @Get()
  async list(@Req() req: Req, @Param('projectId') projectId: string) {
    await this.access.owned(req.user.userId, projectId);
    return { connectors: await this.service.list(projectId) };
  }

  @Post('firebase')
  async firebase(@Req() req: Req, @Param('projectId') projectId: string, @Body() body: FirebaseBody) {
    if (!body.serviceAccountJson || typeof body.serviceAccountJson !== 'object') {
      return err(400, 'invalid_argument', '"serviceAccountJson" object is required.');
    }
    return this.create(req, projectId, 'firebase', 'service_account', 'poll', JSON.stringify(body.serviceAccountJson), body.pollIntervalMinutes);
  }

  @Post('supabase')
  async supabase(@Req() req: Req, @Param('projectId') projectId: string, @Body() body: SupabaseBody) {
    const url = SupabaseConnector.normalizeUrl(body.url ?? '');
    if (!url) return err(400, 'invalid_argument', 'That doesn’t look like a Supabase project URL.');
    let p: string;
    if (body.anonKey || body.statsToken) {
      if (!body.anonKey?.trim() || !body.statsToken || !/^[A-Za-z0-9_-]{32,128}$/.test(body.statsToken)) {
        return err(400, 'invalid_argument', 'Least-privilege mode needs the anon key and the generated token.');
      }
      p = JSON.stringify({ url, mode: 'stats_function', anonKey: body.anonKey.trim(), statsToken: body.statsToken });
    } else {
      if (!body.serviceKey) return err(400, 'invalid_argument', 'Missing service-role key.');
      p = JSON.stringify({ url, serviceKey: body.serviceKey.trim() });
    }
    return this.create(req, projectId, 'supabase', 'api_key', 'poll', p, body.pollIntervalMinutes);
  }

  @Post('stripe')
  async stripe(@Req() req: Req, @Param('projectId') projectId: string, @Body() body: StripeBody) {
    if (!body.apiKey) return err(400, 'invalid_argument', 'Missing API key.');
    const pl = JSON.stringify({ apiKey: body.apiKey, ...(body.webhookSecret ? { webhookSecret: body.webhookSecret } : {}) });
    return this.create(req, projectId, 'stripe', 'api_key', 'both', pl, body.pollIntervalMinutes);
  }

  @Post('generic-webhook')
  async webhook(@Req() req: Req, @Param('projectId') projectId: string, @Body() body: WebhookBody) {
    const secret = CredentialsService.generateSigningSecret();
    return this.create(req, projectId, 'generic-webhook', 'none', 'push', secret, body.pollIntervalMinutes);
  }

  @Post(':provider')
  async external(@Req() req: Req, @Param('projectId') projectId: string, @Param('provider') provider: string, @Body() body: ExternalBody) {
    if (!EXTERNAL_SET.has(provider)) return err(404, 'not_found', 'Unknown connector provider.');
    if (!body.token) return err(400, 'invalid_argument', '"token" is required.');
    const payload = JSON.stringify({
      provider, token: body.token,
      ...(body.organization ? { organization: body.organization } : {}),
      ...(body.project ? { project: body.project } : {}),
      ...(body.repository ? { repository: body.repository } : {}),
      ...(body.projectId ? { projectId: body.projectId } : {}),
      ...(body.region ? { region: body.region } : {}),
      ...(body.monitorUrl ? { monitorUrl: body.monitorUrl } : {}),
      ...(body.teamId ? { teamId: body.teamId } : {}),
    });
    return this.create(req, projectId, provider as ConnectorType, 'api_key', 'poll', payload, body.pollIntervalMinutes);
  }

  @Post(':connectorId/healthcheck')
  async healthcheck(@Req() req: Req, @Param('projectId') projectId: string, @Param('connectorId') connectorId: string) {
    await this.access.owned(req.user.userId, projectId);
    return this.service.healthcheck(projectId, connectorId);
  }

  @Post(':connectorId/rotate-secret')
  async rotate(@Req() req: Req, @Param('projectId') projectId: string, @Param('connectorId') connectorId: string) {
    await this.access.owned(req.user.userId, projectId);
    return this.service.rotateSecret(projectId, connectorId);
  }
}
