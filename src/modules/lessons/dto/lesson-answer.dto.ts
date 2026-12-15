import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsString, Matches, MaxLength } from 'class-validator';

export class SubmitLessonAnswerDto {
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

export class LessonAnswerResultDto {
  @ApiProperty({ type: String }) dialogueId: string;
  @ApiProperty({ type: Boolean }) correct: boolean;
}
