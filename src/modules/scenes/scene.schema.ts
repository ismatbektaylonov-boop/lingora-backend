import { Schema, type Types } from 'mongoose';
import { CATEGORY_MODEL } from '../categories/category.schema.js';
import { LANGUAGE_MODEL } from '../languages/language.schema.js';
import { USER_MODEL } from '../users/user.schema.js';

export const SCENE_MODEL = 'Scene';
export const SCENE_COLLECTION = 'scenes';

export enum SceneStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export enum VideoProvider {
  YOUTUBE = 'YOUTUBE',
}

export interface VideoSource {
  provider: VideoProvider;
  videoId: string;
  startMs: number;
  endMs: number;
}

export interface Scene {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  description: string | null;
  languageId: Types.ObjectId;
  categoryId: Types.ObjectId;
  level: string;
  thumbnailUrl: string | null;
  video: VideoSource;
  sourceAttribution: string | null;
  rightsConfirmed: boolean;
  status: SceneStatus;
  createdBy: Types.ObjectId;
  publishedAt: Date | null;
  publishedDialogueCount: number;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const videoSchema = new Schema<VideoSource>(
  {
    provider: { type: String, enum: VideoProvider, required: true },
    videoId: { type: String, required: true },
    startMs: { type: Number, min: 0, required: true },
    endMs: { type: Number, min: 1, required: true },
  },
  { _id: false },
);

export const sceneSchema = new Schema<Scene>(
  {
    title: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, default: null },
    languageId: {
      type: Schema.Types.ObjectId,
      ref: LANGUAGE_MODEL,
      required: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: CATEGORY_MODEL,
      required: true,
    },
    level: { type: String, required: true },
    thumbnailUrl: { type: String, default: null },
    video: { type: videoSchema, required: true },
    sourceAttribution: { type: String, default: null },
    rightsConfirmed: { type: Boolean, default: false },
    status: { type: String, enum: SceneStatus, default: SceneStatus.DRAFT },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: USER_MODEL,
      required: true,
      immutable: true,
    },
    publishedAt: { type: Date, default: null },
    publishedDialogueCount: { type: Number, default: 0, select: false },
    revision: { type: Number, default: 0, select: false },
  },
  {
    collection: SCENE_COLLECTION,
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);

sceneSchema.index({ status: 1, publishedAt: -1, _id: -1 });
sceneSchema.index({ languageId: 1, status: 1, publishedAt: -1, _id: -1 });
sceneSchema.index({ categoryId: 1, status: 1, publishedAt: -1, _id: -1 });
sceneSchema.index({ level: 1, status: 1, publishedAt: -1, _id: -1 });
