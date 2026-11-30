import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

/**
 * Single Resend client for alerts and digests. With no RESEND_API_KEY the
 * send is logged and then throws, so callers never record an unsent message
 * as delivered (D33).
 */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly resend: Resend | null;
  readonly fromEmail: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('RESEND_API_KEY') ?? '';
    this.fromEmail = config.get<string>('ALERT_FROM_EMAIL') ?? 'Stackduck <alerts@stackduck.app>';
    this.resend = apiKey ? new Resend(apiKey) : null;
    if (!apiKey) this.logger.warn('RESEND_API_KEY is not set — emails will be logged, not sent.');
  }

  get configured(): boolean {
    return this.resend !== null;
  }

  async send(to: string, subject: string, html: string, text?: string): Promise<void> {
    if (!this.resend) {
      this.logger.log(`EMAIL (unsent — no RESEND_API_KEY) to ${to}: ${subject}`);
      throw new Error('Email delivery is not configured.');
    }
    const { error } = await this.resend.emails.send({ from: this.fromEmail, to: [to], subject, html, ...(text ? { text } : {}) });
    if (error) throw new Error(`Resend delivery failed: ${error.message}`);
  }
}

@Global()
@Module({ providers: [MailerService], exports: [MailerService] })
export class MailerModule {}
