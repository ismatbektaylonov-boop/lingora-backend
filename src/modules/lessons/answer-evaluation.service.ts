import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type {
  LessonAnswerResultDto,
  LessonCharacterFeedbackDto,
  PreviewLessonAnswerDto,
  SubmitLessonAnswerDto,
} from './dto/lesson-answer.dto.js';
import { countMatchingPrefix, normalizeAnswer } from './answer-text.js';
import { LessonAttemptsService } from './lesson-attempts.service.js';
import { LessonsService } from './lessons.service.js';

@Injectable()
export class AnswerEvaluationService {
  constructor(
    @Inject(LessonsService) private readonly lessons: LessonsService,
    @Inject(LessonAttemptsService)
    private readonly attempts: LessonAttemptsService,
  ) {}

  async preview(
    slug: string,
    input: PreviewLessonAnswerDto,
  ): Promise<LessonCharacterFeedbackDto> {
    const { answer, reference } = await this.readAnswer(slug, input);
    return {
      checkedAnswer: answer,
      matchedPrefix: countMatchingPrefix(answer, reference),
    };
  }

  async evaluate(
    slug: string,
    input: SubmitLessonAnswerDto,
    userId: string,
  ): Promise<LessonAnswerResultDto> {
    const { key, answer, reference } = await this.readAnswer(slug, input);
    const correct =
      answer.length > 0 && reference.length > 0 && answer === reference;
    await this.attempts.record({
      userId,
      sceneId: key.sceneId,
      dialogueId: input.dialogueId,
      sceneRevision: key.sceneRevision,
      correct,
    });
    return {
      dialogueId: input.dialogueId,
      correct,
      ...(input.characterFeedback && {
        characterFeedback: {
          checkedAnswer: answer,
          matchedPrefix: countMatchingPrefix(answer, reference),
        },
      }),
    };
  }

  private async readAnswer(slug: string, input: PreviewLessonAnswerDto) {
    const key = await this.lessons.getAnswerKey(slug, input.dialogueId);
    if (key.lessonVersion !== input.lessonVersion) {
      throw new ConflictException('Lesson version is no longer current');
    }

    const answer = normalizeAnswer(input.answer);
    const reference = normalizeAnswer(key.text);
    return { key, answer, reference };
  }
}
