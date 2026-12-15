import { ConflictException } from '@nestjs/common';
import { validate } from 'class-validator';
import { AnswerEvaluationService } from './answer-evaluation.service.js';
import { SubmitLessonAnswerDto } from './dto/lesson-answer.dto.js';
import type { LessonsService } from './lessons.service.js';

const dialogueId = '507f1f77bcf86cd799439011';
const lessonVersion = 'a'.repeat(64);

describe('AnswerEvaluationService', () => {
  const getAnswerKey = vi.fn();
  const service = new AnswerEvaluationService({
    getAnswerKey,
  } as unknown as LessonsService);
  const input = (answer: string) => ({ dialogueId, lessonVersion, answer });

  beforeEach(() => getAnswerKey.mockReset());

  it('ignores case, apostrophes, punctuation and repeated whitespace', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      text: "Hello, don't stop!",
    });
    await expect(
      service.evaluate('scene', input(' HELLO — Don’t   STOP. ')),
    ).resolves.toEqual({
      dialogueId,
      correct: true,
    });
    expect(getAnswerKey).toHaveBeenCalledWith('scene', dialogueId);
  });

  it('normalizes Hangul composition while preserving word spacing', async () => {
    getAnswerKey.mockResolvedValue({ lessonVersion, text: '안녕 하세요' });
    await expect(
      service.evaluate('scene', input('안녕 하세요!')),
    ).resolves.toEqual({ dialogueId, correct: true });
    await expect(
      service.evaluate('scene', input('안녕하세요')),
    ).resolves.toEqual({ dialogueId, correct: false });
  });

  it('keeps distinct words, diacritics and meaningful symbols distinct', async () => {
    getAnswerKey.mockResolvedValue({ lessonVersion, text: 'café + tea' });
    for (const answer of ['cafe + tea', 'café + coffee', 'café tea']) {
      await expect(service.evaluate('scene', input(answer))).resolves.toEqual({
        dialogueId,
        correct: false,
      });
    }
    await expect(
      service.evaluate('scene', input('cafe\u0301 + tea')),
    ).resolves.toEqual({ dialogueId, correct: true });
  });

  it('never accepts an empty normalized answer or key', async () => {
    getAnswerKey.mockResolvedValue({ lessonVersion, text: '!!!' });
    await expect(service.evaluate('scene', input('???'))).resolves.toEqual({
      dialogueId,
      correct: false,
    });
    getAnswerKey.mockResolvedValue({ lessonVersion, text: 'word' });
    await expect(service.evaluate('scene', input("''"))).resolves.toEqual({
      dialogueId,
      correct: false,
    });
  });

  it('rejects stale versions', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion: 'b'.repeat(64),
      text: 'answer',
    });
    await expect(
      service.evaluate('scene', input('answer')),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('SubmitLessonAnswerDto', () => {
  it('validates the identifier, nonblank answer, length and version', async () => {
    const dto = Object.assign(new SubmitLessonAnswerDto(), {
      dialogueId,
      answer: 'answer',
      lessonVersion,
    });
    expect(await validate(dto)).toHaveLength(0);
    for (const invalid of [
      { dialogueId: 'bad' },
      { answer: '  ' },
      { answer: 'x'.repeat(4001) },
      { lessonVersion: 'A'.repeat(64) },
      { lessonVersion: 'a'.repeat(63) },
    ]) {
      expect(
        (
          await validate(
            Object.assign(new SubmitLessonAnswerDto(), dto, invalid),
          )
        ).length,
      ).toBeGreaterThan(0);
    }
  });
});
