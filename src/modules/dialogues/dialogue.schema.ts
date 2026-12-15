import { Schema, type Types } from 'mongoose';
import { SCENE_MODEL } from '../scenes/scene.schema.js';

export const DIALOGUE_MODEL = 'Dialogue';

export interface Translation {
  languageCode: string;
  text: string;
}

export interface Dialogue {
  _id: Types.ObjectId;
  sceneId: Types.ObjectId;
  order: number;
  speaker: string | null;
  startMs: number;
  endMs: number;
  text: string;
  translations: Translation[];
  hint: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const translationSchema = new Schema<Translation>(
  {
    languageCode: { type: String, required: true, lowercase: true, trim: true },
    text: { type: String, required: true },
  },
  { _id: false },
);

export const dialogueSchema = new Schema<Dialogue>(
  {
    sceneId: {
      type: Schema.Types.ObjectId,
      ref: SCENE_MODEL,
      required: true,
      immutable: true,
    },
    order: { type: Number, min: 1, required: true },
    speaker: { type: String, default: null },
    startMs: { type: Number, min: 0, required: true },
    endMs: { type: Number, min: 1, required: true },
    text: { type: String, required: true },
    translations: { type: [translationSchema], default: [] },
    hint: { type: String, default: null },
  },
  {
    collection: 'dialogues',
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);

dialogueSchema.index({ sceneId: 1, order: 1 }, { unique: true });
