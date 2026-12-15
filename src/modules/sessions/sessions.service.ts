import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { Configuration } from '../../config/environment.js';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { SESSION_MODEL, type Session } from './session.schema.js';

const maxRefreshRotations = 4096;
const lastHistoryEntry = `usedRefreshTokenHashes.${maxRefreshRotations - 1}`;

export interface IssuedRefreshToken {
  sessionId: string;
  token: string;
  expiresAt: Date;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function activeSession(now = new Date()) {
  return { expiresAt: { $gt: now }, revokedAt: null };
}

@Injectable()
export class SessionsService {
  private readonly ttlMs: number;

  constructor(
    @InjectModel(SESSION_MODEL) private readonly sessions: Model<Session>,
    @Inject(ConfigService) config: ConfigService<Configuration>,
  ) {
    this.ttlMs = config.getOrThrow('auth.refreshTtlMs', { infer: true });
  }

  async create(
    userId: Types.ObjectId,
    userSessionVersion: number,
  ): Promise<IssuedRefreshToken> {
    await ensureIndexes(this.sessions);
    const token = randomBytes(32).toString('base64url');
    const session = await this.sessions.create({
      userId,
      userSessionVersion,
      refreshTokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + this.ttlMs),
    });
    return {
      sessionId: session._id.toHexString(),
      token,
      expiresAt: session.expiresAt,
    };
  }

  findActive(sessionId: string, userId: string) {
    return this.sessions
      .findOne({ _id: sessionId, userId, ...activeSession() })
      .lean()
      .exec();
  }

  async findByRefreshToken(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

    const hash = hashToken(token);
    const session = await this.sessions
      .findOne({
        refreshTokenHash: hash,
        ...activeSession(),
      })
      .lean()
      .exec();

    if (!session) await this.revokeReusedToken(hash);
    return session;
  }

  async rotate(
    sessionId: Types.ObjectId,
    oldToken: string,
  ): Promise<IssuedRefreshToken | null> {
    const hash = hashToken(oldToken);
    const token = randomBytes(32).toString('base64url');
    const session = await this.sessions
      .findOneAndUpdate(
        {
          _id: sessionId,
          ...activeSession(),
          refreshTokenHash: hash,
          [lastHistoryEntry]: { $exists: false },
        },
        {
          $set: { refreshTokenHash: hashToken(token) },
          $push: { usedRefreshTokenHashes: hash },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();

    if (!session) {
      await this.revokeReusedToken(hash);
      return null;
    }
    return {
      sessionId: session._id.toHexString(),
      token,
      expiresAt: session.expiresAt,
    };
  }

  async revoke(sessionId: string, userId: string): Promise<void> {
    await this.sessions.updateOne(
      { _id: sessionId, userId, ...activeSession() },
      { $set: { revokedAt: new Date() } },
    );
  }

  async revokePreviousVersions(
    userId: Types.ObjectId,
    currentVersion: number,
  ): Promise<void> {
    await this.sessions.updateMany(
      {
        userId,
        userSessionVersion: { $lt: currentVersion },
        ...activeSession(),
      },
      { $set: { revokedAt: new Date() } },
    );
  }

  private async revokeReusedToken(hash: string): Promise<void> {
    await this.sessions.updateOne(
      {
        ...activeSession(),
        $or: [
          { usedRefreshTokenHashes: hash },
          { refreshTokenHash: hash, [lastHistoryEntry]: { $exists: true } },
        ],
      },
      { $set: { revokedAt: new Date() } },
    );
  }
}
