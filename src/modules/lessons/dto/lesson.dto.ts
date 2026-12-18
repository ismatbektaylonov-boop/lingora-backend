import { ApiProperty } from '@nestjs/swagger';
import { PublicSceneDetailDto } from '../../scenes/dto/scene.dto.js';

export class LessonTranslationDto {
  @ApiProperty({ type: String }) languageCode: string;
  @ApiProperty({ type: String }) text: string;
}

export class LessonAnswerWordDto {
  @ApiProperty({ type: Number }) length: number;
  @ApiProperty({ type: String }) firstLetter: string;
}

export class LessonExerciseDto {
  @ApiProperty({ type: String }) dialogueId: string;
  @ApiProperty({ type: Number }) order: number;
  @ApiProperty({
    type: Number,
    description: 'Timestamp in the original source, in milliseconds.',
  })
  startMs: number;
  @ApiProperty({
    type: Number,
    description: 'Timestamp in the original source, in milliseconds.',
  })
  endMs: number;
  @ApiProperty({ type: String, nullable: true }) speaker: string | null;
  @ApiProperty({ type: String, nullable: true }) hint: string | null;
  @ApiProperty({ type: [LessonTranslationDto] })
  translations: LessonTranslationDto[];
  @ApiProperty({ type: [LessonAnswerWordDto] })
  answerPattern: LessonAnswerWordDto[];
}

export class LessonDto {
  @ApiProperty({ type: PublicSceneDetailDto }) scene: PublicSceneDetailDto;
  @ApiProperty({
    type: String,
    pattern: '^[a-f0-9]{64}$',
    description: 'Opaque version to send with each answer.',
  })
  lessonVersion: string;
  @ApiProperty({ type: [LessonExerciseDto] }) exercises: LessonExerciseDto[];
}
