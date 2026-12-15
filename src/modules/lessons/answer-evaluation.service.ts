import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type {
  LessonAnswerResultDto,
  SubmitLessonAnswerDto,
} from './dto/lesson-answer.dto.js';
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
  ) {}

  async evaluate(
    slug: string,
    input: SubmitLessonAnswerDto,
  ): Promise<LessonAnswerResultDto> {
    const key = await this.lessons.getAnswerKey(slug, input.dialogueId);
    if (key.lessonVersion !== input.lessonVersion) {
      throw new ConflictException('Lesson version is no longer current');
    }

    const answer = normalizeAnswer(input.answer);
    const reference = normalizeAnswer(key.text);
    return {
      dialogueId: input.dialogueId,
      correct:
        answer.length > 0 && reference.length > 0 && answer === reference,
    };
  }
}
