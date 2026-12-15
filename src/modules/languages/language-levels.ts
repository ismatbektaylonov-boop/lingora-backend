import { BadRequestException } from '@nestjs/common';
import type { LanguageLevel } from './language.schema.js';

export function validateLanguageLevels(levels: LanguageLevel[]): void {
  if (new Set(levels.map(({ code }) => code)).size !== levels.length) {
    throw new BadRequestException(
      'Level codes must be unique within a language.',
    );
  }
  if (
    levels.length === 0 ||
    levels.some(
      ({ sortOrder }, index) =>
        !Number.isSafeInteger(sortOrder) ||
        sortOrder < 1 ||
        (index > 0 && sortOrder <= levels[index - 1].sortOrder),
    )
  ) {
    throw new BadRequestException(
      'Levels must be listed in strictly increasing positive sort order.',
    );
  }
}
