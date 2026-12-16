import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import {
  LESSON_ATTEMPT_MODEL,
  type LessonAttempt,
} from './lesson-attempt.schema.js';

export interface RecordLessonAttempt {
  userId: string;
  sceneId: string;
  dialogueId: string;
  sceneRevision: number;
  correct: boolean;
}

@Injectable()
export class LessonAttemptsService {
  constructor(
    @InjectModel(LESSON_ATTEMPT_MODEL)
    private readonly attempts: Model<LessonAttempt>,
  ) {}

  async record(input: RecordLessonAttempt): Promise<void> {
    await ensureIndexes(this.attempts);
    await this.attempts.create({
      userId: new Types.ObjectId(input.userId),
      sceneId: new Types.ObjectId(input.sceneId),
      dialogueId: new Types.ObjectId(input.dialogueId),
      sceneRevision: input.sceneRevision,
      correct: input.correct,
    });
  }
}
