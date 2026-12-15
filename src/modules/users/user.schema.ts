import { Schema, type Types } from 'mongoose';

export enum UserRole {
  USER = 'USER',
  ADMIN = 'ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  BLOCKED = 'BLOCKED',
}

export const USER_MODEL = 'User';

export interface User {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  avatar: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  sessionVersion: number;
}

export const userSchema = new Schema<User>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    avatar: { type: String, default: null },
    role: {
      type: String,
      enum: UserRole,
      default: UserRole.USER,
      required: true,
    },
    status: {
      type: String,
      enum: UserStatus,
      default: UserStatus.ACTIVE,
      required: true,
    },
    emailVerifiedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    sessionVersion: { type: Number, default: 0, required: true },
  },
  {
    collection: 'users',
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);
