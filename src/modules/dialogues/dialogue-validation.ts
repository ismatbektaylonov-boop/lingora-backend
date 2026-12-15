import { BadRequestException, ConflictException } from '@nestjs/common';
import type { VideoSource } from '../scenes/scene.schema.js';
import type { Dialogue } from './dialogue.schema.js';

type Interval = Pick<Dialogue, 'startMs' | 'endMs'>;

export function validateDialogue(
  dialogue: Interval & Pick<Dialogue, 'order' | 'text' | 'translations'>,
  video: Pick<VideoSource, 'startMs' | 'endMs'>,
): void {
  if (
    !Number.isSafeInteger(dialogue.order) ||
    dialogue.order < 1 ||
    !dialogue.text.trim()
  ) {
    throw new BadRequestException(
      'A positive dialogue order and nonempty text are required.',
    );
  }
  if (
    !Number.isSafeInteger(dialogue.startMs) ||
    !Number.isSafeInteger(dialogue.endMs) ||
    dialogue.startMs < video.startMs ||
    dialogue.endMs > video.endMs ||
    dialogue.endMs <= dialogue.startMs
  ) {
    throw new BadRequestException(
      'Dialogue timestamps must be increasing and within the scene video range.',
    );
  }
  const languageCodes = dialogue.translations.map(({ languageCode }) =>
    languageCode.trim().toLowerCase(),
  );
  if (
    new Set(languageCodes).size !== languageCodes.length ||
    dialogue.translations.some(({ text }) => !text.trim())
  ) {
    throw new BadRequestException(
      'Translations require nonempty text and unique language codes.',
    );
  }
}

export function assertChronological(dialogues: Interval[]): void {
  if (
    dialogues.some(
      (dialogue, index) =>
        index > 0 && dialogue.startMs < dialogues[index - 1].endMs,
    )
  ) {
    throw new ConflictException(
      'Dialogue order must follow non-overlapping chronological playback.',
    );
  }
}

export function validatePublishableDialogues(
  dialogues: Dialogue[],
  video: VideoSource,
): void {
  if (
    !dialogues.length ||
    dialogues.some(({ order }, index) => order !== index + 1)
  ) {
    throw new ConflictException(
      'Publication requires dialogues with contiguous order starting at 1.',
    );
  }
  for (const dialogue of dialogues) validateDialogue(dialogue, video);
  assertChronological(dialogues);
}
