import { Schema, type Types } from 'mongoose';
import { DIALOGUE_MODEL } from '../dialogues/dialogue.schema.js';
import { SCENE_MODEL } from '../scenes/scene.schema.js';
import { USER_MODEL } from '../users/user.schema.js';

export const LESSON_ATTEMPT_MODEL = 'LessonAttempt';
export const LESSON_ATTEMPT_COLLECTION = 'lessonAttempts';

export interface LessonAttempt {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  sceneId: Types.ObjectId;
  dialogueId: Types.ObjectId;
  sceneRevision: number;
  correct: boolean;
  attemptedAt: Date;
}

export const lessonAttemptSchema = new Schema<LessonAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: USER_MODEL, required: true },
    sceneId: { type: Schema.Types.ObjectId, ref: SCENE_MODEL, required: true },
    dialogueId: {
      type: Schema.Types.ObjectId,
      ref: DIALOGUE_MODEL,
      required: true,
    },
    sceneRevision: { type: Number, required: true, min: 0 },
    correct: { type: Boolean, required: true },
    attemptedAt: { type: Date, required: true, default: Date.now },
  },
  {
    collection: LESSON_ATTEMPT_COLLECTION,
    autoCreate: false,
    autoIndex: false,
  },
);

lessonAttemptSchema.index({ userId: 1, sceneId: 1, sceneRevision: 1 });
