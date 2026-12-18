import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsMongoId,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class PreviewLessonAnswerDto {
  @ApiProperty({ type: String })
  @IsMongoId()
  dialogueId: string;

  @ApiProperty({ type: String, maxLength: 4000 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  answer: string;

  @ApiProperty({ type: String, pattern: '^[a-f0-9]{64}$' })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  lessonVersion: string;
}

export class SubmitLessonAnswerDto extends PreviewLessonAnswerDto {
  @ApiPropertyOptional({ type: Boolean })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  characterFeedback?: boolean;
}

export class LessonCharacterFeedbackDto {
  @ApiProperty({ type: String, description: 'The normalized submitted answer' })
  checkedAnswer: string;

  @ApiProperty({
    type: Number,
    description: 'Number of matching graphemes before the first difference',
  })
  matchedPrefix: number;
}

export class LessonAnswerResultDto {
  @ApiProperty({ type: String }) dialogueId: string;
  @ApiProperty({ type: Boolean }) correct: boolean;
  @ApiPropertyOptional({ type: LessonCharacterFeedbackDto })
  characterFeedback?: LessonCharacterFeedbackDto;
}
