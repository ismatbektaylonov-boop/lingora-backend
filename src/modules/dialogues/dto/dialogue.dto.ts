import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsMongoId,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LanguageCode,
  PaginationDto,
  TrimmedText,
} from '../../../common/content/content.dto.js';
import type { Dialogue } from '../dialogue.schema.js';

export class DialogueTranslationDto {
  @ApiProperty({ type: String, example: 'uz' })
  @LanguageCode()
  languageCode: string;

  @ApiProperty({ type: String, example: 'Bu yerda nima qilyapsan?' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  text: string;
}

export class CreateDialogueDto {
  @ApiProperty({ type: Number, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  order: number;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Alex' })
  @IsOptional()
  @TrimmedText(100)
  speaker?: string | null;

  @ApiProperty({ type: Number, example: 122000 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  startMs: number;

  @ApiProperty({ type: Number, example: 125500 })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  endMs: number;

  @ApiProperty({ type: String, example: '여기서 뭐 하고 있어?' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  text: string;

  @ApiPropertyOptional({ type: [DialogueTranslationDto], default: [] })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DialogueTranslationDto)
  translations?: DialogueTranslationDto[];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @TrimmedText(2000)
  hint?: string | null;
}

export class UpdateDialogueDto extends PartialType(CreateDialogueDto, {
  skipNullProperties: false,
}) {}

export class SceneIdParamDto {
  @ApiProperty({ type: String })
  @IsMongoId()
  sceneId: string;
}

export class ReorderDialoguesDto {
  @ApiProperty({
    type: [String],
    description:
      'Every dialogue ID in the scene, in chronological playback order.',
  })
  @IsArray()
  @IsMongoId({ each: true })
  dialogueIds: string[];
}

export class DialogueDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) sceneId: string;
  @ApiProperty({ type: Number }) order: number;
  @ApiProperty({ type: String, nullable: true }) speaker: string | null;
  @ApiProperty({ type: Number }) startMs: number;
  @ApiProperty({ type: Number }) endMs: number;
  @ApiProperty({ type: String }) text: string;
  @ApiProperty({ type: [DialogueTranslationDto] })
  translations: DialogueTranslationDto[];
  @ApiProperty({ type: String, nullable: true }) hint: string | null;
  @ApiProperty({ type: Date }) createdAt: Date;
  @ApiProperty({ type: Date }) updatedAt: Date;

  static from(row: Dialogue): DialogueDto {
    return {
      id: row._id.toHexString(),
      sceneId: row.sceneId.toHexString(),
      order: row.order,
      speaker: row.speaker,
      startMs: row.startMs,
      endMs: row.endMs,
      text: row.text,
      translations: row.translations.map(({ languageCode, text }) => ({
        languageCode,
        text,
      })),
      hint: row.hint,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

export class DialoguePageDto {
  @ApiProperty({ type: [DialogueDto] }) items: DialogueDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}
