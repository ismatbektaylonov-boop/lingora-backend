import { ConflictException } from '@nestjs/common';
import { validate } from 'class-validator';
import { AnswerEvaluationService } from './answer-evaluation.service.js';
import { SubmitLessonAnswerDto } from './dto/lesson-answer.dto.js';
import type { LessonAttemptsService } from './lesson-attempts.service.js';
import type { LessonsService } from './lessons.service.js';

const dialogueId = '507f1f77bcf86cd799439011';
const lessonVersion = 'a'.repeat(64);
const userId = '507f1f77bcf86cd799439012';
const sceneId = '507f1f77bcf86cd799439013';
const sceneRevision = 7;

describe('AnswerEvaluationService', () => {
  const getAnswerKey = vi.fn();
  const record = vi.fn().mockResolvedValue(undefined);
  const service = new AnswerEvaluationService(
    { getAnswerKey } as unknown as LessonsService,
    { record } as unknown as LessonAttemptsService,
  );
  const input = (answer: string) => ({ dialogueId, lessonVersion, answer });

  beforeEach(() => {
    getAnswerKey.mockReset();
    record.mockReset().mockResolvedValue(undefined);
  });

  it('ignores case, apostrophes, punctuation and repeated whitespace', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: "Hello, don't stop!",
    });
    await expect(
      service.evaluate('scene', input(' HELLO — Don’t   STOP. '), userId),
    ).resolves.toEqual({
      dialogueId,
      correct: true,
    });
    expect(getAnswerKey).toHaveBeenCalledWith('scene', dialogueId);
    expect(record).toHaveBeenCalledExactlyOnceWith({
      userId,
      sceneId,
      dialogueId,
      sceneRevision,
      correct: true,
    });
  });

  it('normalizes Hangul composition while preserving word spacing', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: '안녕 하세요',
    });
    await expect(
      service.evaluate('scene', input('안녕 하세요!'), userId),
    ).resolves.toEqual({ dialogueId, correct: true });
    await expect(
      service.evaluate('scene', input('안녕하세요'), userId),
    ).resolves.toEqual({ dialogueId, correct: false });
  });

  it('keeps distinct words, diacritics and meaningful symbols distinct', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: 'café + tea',
    });
    for (const answer of ['cafe + tea', 'café + coffee', 'café tea']) {
      await expect(
        service.evaluate('scene', input(answer), userId),
      ).resolves.toEqual({
        dialogueId,
        correct: false,
      });
    }
    await expect(
      service.evaluate('scene', input('cafe\u0301 + tea'), userId),
    ).resolves.toEqual({ dialogueId, correct: true });
  });

  it('reports the matching grapheme prefix of the submission when requested', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: '안녕 👩‍💻 세계',
    });
    await expect(
      service.evaluate(
        'scene',
        { ...input('안녕 👩‍💻 바다!'), characterFeedback: true },
        userId,
      ),
    ).resolves.toEqual({
      dialogueId,
      correct: false,
      characterFeedback: { checkedAnswer: '안녕 👩‍💻 바다', matchedPrefix: 5 },
    });
  });

  it('never accepts an empty normalized answer or key', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: '!!!',
    });
    await expect(
      service.evaluate('scene', input('???'), userId),
    ).resolves.toEqual({
      dialogueId,
      correct: false,
    });
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: 'word',
    });
    await expect(
      service.evaluate('scene', input("''"), userId),
    ).resolves.toEqual({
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
      service.evaluate('scene', input('answer'), userId),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(record).not.toHaveBeenCalled();
  });

  it('records incorrect answers and propagates write failures', async () => {
    getAnswerKey.mockResolvedValue({
      lessonVersion,
      sceneId,
      sceneRevision,
      text: 'answer',
    });
    await expect(
      service.evaluate('scene', input('wrong'), userId),
    ).resolves.toEqual({ dialogueId, correct: false });
    expect(record).toHaveBeenCalledExactlyOnceWith({
      userId,
      sceneId,
      dialogueId,
      sceneRevision,
      correct: false,
    });
    const error = new Error('database unavailable');
    record.mockRejectedValueOnce(error);
    await expect(
      service.evaluate('scene', input('answer'), userId),
    ).rejects.toBe(error);
  });

  it('does not record when the answer key cannot be found', async () => {
    const error = new Error('not found');
    getAnswerKey.mockRejectedValue(error);
    await expect(
      service.evaluate('scene', input('answer'), userId),
    ).rejects.toBe(error);
    expect(record).not.toHaveBeenCalled();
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
      { characterFeedback: 'true' },
      { characterFeedback: null },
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
