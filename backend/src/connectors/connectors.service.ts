import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../common/audit.service';
import { err } from '../common/errors';
import { ConnectorType } from '../common/types';
import { CredentialsService } from '../credentials/credentials.service';
import { Connector } from '../entities/connector.entity';
import { ConnectorsRegistry } from './connectors-registry.service';
import { newConnectorId } from './dto';

/**
 * Copy-paste samples for the timestamped webhook scheme
 * (HMAC-SHA256(secret, `${timestamp}.${rawBody}`) + X-Stackduck-Timestamp).
 */
function webhookSnippet(ingestUrl: string): { node: string; curl: string } {
  // Leads with the one-file helper (packages/stackduck-node); raw signing is in the docs.
  const node = `// Copy packages/stackduck-node/index.mjs from the Stackduck repo as stackduck.mjs
import { Stackduck } from './stackduck.mjs';

const stackduck = new Stackduck({
  url: '${ingestUrl}',
  secret: process.env.STACKDUCK_SIGNING_SECRET,
});

stackduck.signup();               // or .revenue(49, 'usd'), .error(), .track('orders')
await stackduck.flush();          // before a serverless handler returns`;
  const curl = `BODY='{"metricType":"user_metrics","key":"signups","value":1}'
TS=$(date +%s)
SIG=$(printf '%s' "$TS.$BODY" | openssl dgst -sha256 -hmac "$STACKDUCK_SIGNING_SECRET" | awk '{print $NF}')
curl -X POST "${ingestUrl}" -H 'Content-Type: application/json' -H "X-Stackduck-Timestamp: $TS" -H "X-Stackduck-Signature: $SIG" -d "$BODY"`;
  return { node, curl };
}

@Injectable()
export class ConnectorsService {
  constructor(
    @InjectRepository(Connector) private readonly connectors: Repository<Connector>,
    private readonly registry: ConnectorsRegistry,
    private readonly creds: CredentialsService,
    private readonly audit: AuditService,
  ) {}

  async list(projectId: string) {
    const conns = await this.connectors.find({ where: { projectId }, order: { createdAt: 'ASC' } });
    return conns.map((c) => this.sanitize(c));
  }

  private async find(projectId: string, connectorId: string) {
    const conn = await this.connectors.findOne({ where: { id: connectorId, projectId } });
    return conn ?? err(404, 'not_found', 'Connector not found.');
  }

  sanitize(c: Connector) {
    const { credentialsEnc, previousCredentialsEnc, ...rest } = c;
    void credentialsEnc;
    void previousCredentialsEnc;
    return rest;
  }

  /**
   * Stores a connector (encrypted credentials) and runs the provider check.
   * A failed check still saves the connector, in `error`, and answers 200 with
   * `healthCheck.ok: false` so the form can say what to fix.
   */
  async create(
    userId: string, projectId: string, type: ConnectorType,
    authType: Connector['authType'], fetchMode: Connector['fetchMode'],
    secretPayload: string, pollInterval?: number,
  ) {
    const dup = await this.connectors.findOne({ where: { projectId, type } });
    if (dup) return err(409, 'duplicate_connector', `A ${type} connector already exists (1:1 in v1).`);
    const id = newConnectorId();
    const credentialsEnc = this.creds.encrypt(secretPayload);
    const healthCheck = await this.registry.healthCheck(type, credentialsEnc);
    const conn = await this.connectors.save(this.connectors.create({
      id, projectId, type, authType, fetchMode,
      capabilities: this.registry.capabilitiesFor(type),
      credentialsEnc,
      status: healthCheck.ok ? 'connected' : type === 'generic-webhook' ? 'pending' : 'error',
      lastError: healthCheck.ok ? null : healthCheck.detail,
      lastHealthCheck: new Date(),
      // Null follows the owner's plan cadence; an explicit value can only slow polling down.
      pollIntervalMinutes: pollInterval ?? null,
    }));
    // Connection event only — credentials are never part of the log line.
    this.audit.event('connector.created', {
      connector_id: id, project_id: projectId, owner_id: userId, type,
      health: healthCheck.ok ? 'ok' : 'failed',
    });
    const base = process.env.PUBLIC_API_BASE ?? `http://localhost:${process.env.PORT ?? 3001}`;
    // The copy-paste snippet is generated server-side from the live scheme so
    // client samples can never drift out of sync with verification again.
    const extra = type === 'generic-webhook'
      ? { signingSecret: secretPayload, ingestUrl: `${base}/v1/ingest/${id}`, snippet: webhookSnippet(`${base}/v1/ingest/${id}`) }
      : type === 'stripe' ? { stripeEndpoint: `${base}/v1/stripe/${id}` } : {};
    return {
      ...(healthCheck.ok ? {} : { error: { code: 'connector_unhealthy', message: healthCheck.detail } }),
      connector: this.sanitize(conn), healthCheck, ...extra,
    };
  }

  async healthcheck(projectId: string, connectorId: string) {
    const conn = await this.find(projectId, connectorId);
    if (conn.type === 'generic-webhook') return err(400, 'invalid_argument', 'healthCheck is only callable for API-key/poll connectors.');
    const healthCheck = await this.registry.healthCheck(conn.type, conn.credentialsEnc);
    this.audit.event('connector.healthcheck', { connector_id: conn.id, project_id: projectId, type: conn.type, ok: healthCheck.ok });
    await this.connectors.update({ id: conn.id }, {
      status: healthCheck.ok ? 'connected' : 'error',
      lastError: healthCheck.ok ? null : healthCheck.detail, lastHealthCheck: new Date(),
    });
    return { connector: this.sanitize(await this.connectors.findOneOrFail({ where: { id: conn.id } })), healthCheck };
  }

  /** New signing secret; the old one keeps working for 24 hours. */
  async rotateSecret(projectId: string, connectorId: string) {
    const conn = await this.find(projectId, connectorId);
    if (conn.type !== 'generic-webhook') return err(400, 'invalid_argument', 'Only webhook connectors have a signing secret.');
    const newSecret = CredentialsService.generateSigningSecret();
    const graceUntil = new Date(Date.now() + 86400000);
    await this.connectors.update({ id: conn.id }, { previousCredentialsEnc: conn.credentialsEnc, credentialsEnc: this.creds.encrypt(newSecret), graceUntil });
    this.audit.event('connector.secret_rotated', { connector_id: conn.id, project_id: projectId });
    return { signingSecret: newSecret, graceUntil: graceUntil.toISOString() };
  }
}
