import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * User — replaces Firebase Auth. Password logins store bcrypt hashes
 * (never plaintext); OAuth logins store provider+providerId link.
 */
@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'citext', nullable: true })
  email?: string | null;

  /** bcrypt hash for local strategy; null for OAuth-only accounts. */
  @Column({ name: 'password_hash', type: 'text', nullable: true })
  passwordHash?: string | null;

  @Column({ name: 'display_name', type: 'text', nullable: true })
  displayName?: string | null;

  @Column({ name: 'photo_url', type: 'text', nullable: true })
  photoUrl?: string | null;

  /** e.g. "google:12345", "github:67890" — unique OAuth links. */
  @Index({ unique: true })
  @Column({ name: 'provider_key', type: 'text', nullable: true })
  providerKey?: string | null;

  /** The user's customer id in Bachs, saved from their first subscription webhook. */
  @Column({ name: 'bachs_customer_id', type: 'text', nullable: true })
  bachsCustomerId?: string | null;

  /** Signup consent record (mirrors Firestore users/{uid} consent doc). */
  @Column({ name: 'consent_accepted_at', type: 'timestamptz', nullable: true })
  consentAcceptedAt?: Date | null;

  /**
   * Account preferences (default chart window, portfolio sort, email flags).
   * Merged server-side against an allowlist on PATCH — never trusted wholesale.
   */
  @Column({ type: 'jsonb', nullable: true })
  prefs?: Record<string, unknown> | null;

  /** When the last digest went out (or was skipped) — keeps the hourly sweep idempotent. */
  @Column({ name: 'last_digest_sent_at', type: 'timestamptz', nullable: true })
  lastDigestSentAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

@Entity({ name: 'refresh_tokens' })
@Index(['userId'])
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  /** SHA-256 of the opaque refresh token (token itself never stored). */
  @Index({ unique: true })
  @Column({ name: 'token_hash', type: 'text' })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
