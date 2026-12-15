import { Schema, type Types } from 'mongoose';
import { USER_MODEL } from '../users/user.schema.js';

export const SESSION_MODEL = 'Session';

export interface Session {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  refreshTokenHash: string;
  usedRefreshTokenHashes: string[];
  userSessionVersion: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const sessionSchema = new Schema<Session>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: USER_MODEL,
      required: true,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      select: false,
      unique: true,
    },
    usedRefreshTokenHashes: {
      type: [String],
      default: [],
      select: false,
      index: true,
    },
    userSessionVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    revokedAt: { type: Date, default: null },
  },
  {
    collection: 'sessions',
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);
