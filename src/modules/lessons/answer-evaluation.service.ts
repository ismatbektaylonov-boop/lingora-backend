import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type {
  LessonAnswerResultDto,
  SubmitLessonAnswerDto,
} from './dto/lesson-answer.dto.js';
import { LessonAttemptsService } from './lesson-attempts.service.js';
import { LessonsService } from './lessons.service.js';

function normalizeAnswer(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc\uff07]/gu, '')
    .replace(/\p{P}+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

@Injectable()
export class AnswerEvaluationService {
  constructor(
    @Inject(LessonsService) private readonly lessons: LessonsService,
    @Inject(LessonAttemptsService)
    private readonly attempts: LessonAttemptsService,
  ) {}

  async evaluate(
    slug: string,
    input: SubmitLessonAnswerDto,
    userId: string,
  ): Promise<LessonAnswerResultDto> {
    const key = await this.lessons.getAnswerKey(slug, input.dialogueId);
    if (key.lessonVersion !== input.lessonVersion) {
      throw new ConflictException('Lesson version is no longer current');
    }

    const answer = normalizeAnswer(input.answer);
    const reference = normalizeAnswer(key.text);
    const correct =
      answer.length > 0 && reference.length > 0 && answer === reference;
    await this.attempts.record({
      userId,
      sceneId: key.sceneId,
      dialogueId: input.dialogueId,
      sceneRevision: key.sceneRevision,
      correct,
    });
    return { dialogueId: input.dialogueId, correct };
  }
}
