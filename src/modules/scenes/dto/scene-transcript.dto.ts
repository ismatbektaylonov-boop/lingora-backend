import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsObject,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TrimmedText } from '../../../common/content/content.dto.js';
import { CreateDialogueDto } from '../../dialogues/dto/dialogue.dto.js';
import { youtubeIdPattern } from '../video-source.js';
import { AdminSceneDto } from './scene.dto.js';

export class TranscriptCueDto extends OmitType(CreateDialogueDto, [
  'order',
] as const) {}

export class ImportSceneTranscriptDto {
  @ApiProperty({
    type: String,
    description: 'The scene’s existing YouTube ID.',
  })
  @IsString()
  @Matches(youtubeIdPattern)
  videoId: string;

  @ApiPropertyOptional({ type: String, maxLength: 2000 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @TrimmedText(2000)
  description?: string;

  @ApiProperty({ type: [TranscriptCueDto] })
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TranscriptCueDto)
  cues: TranscriptCueDto[];
}

export class SceneTranscriptResultDto {
  @ApiProperty({ type: Number }) dialogueCount: number;
  @ApiProperty({ type: Number }) added: number;
  @ApiProperty({ type: AdminSceneDto }) scene: AdminSceneDto;
}
