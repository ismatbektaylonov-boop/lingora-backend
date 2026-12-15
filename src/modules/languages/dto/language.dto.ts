import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LanguageCode,
  LevelCode,
  PaginationDto,
  TrimmedText,
} from '../../../common/content/content.dto.js';
import type { Language } from '../language.schema.js';

export class LanguageLevelDto {
  @ApiProperty({
    type: String,
    example: 'A1',
    description: 'Difficulty code defined by this language.',
  })
  @LevelCode()
  code: string;

  @ApiProperty({ type: String, example: 'Beginner' })
  @TrimmedText(80)
  label: string;

  @ApiProperty({ type: Number, minimum: 1 })
  @IsInt()
  @Min(1)
  sortOrder: number;
}

export class CreateLanguageDto {
  @ApiProperty({ type: String, example: 'English' })
  @TrimmedText(100)
  name: string;

  @ApiProperty({ type: String, example: 'English' })
  @TrimmedText(100)
  nativeName: string;

  @ApiProperty({ type: String, example: 'en' })
  @LanguageCode()
  code: string;

  @ApiProperty({
    type: [LanguageLevelDto],
    description: 'Language-specific levels in increasing sort order.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => LanguageLevelDto)
  levels: LanguageLevelDto[];

  @ApiPropertyOptional({ type: Boolean, default: true })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateLanguageDto extends PartialType(
  OmitType(CreateLanguageDto, ['code']),
  { skipNullProperties: false },
) {}

export class LanguageCodeParamDto {
  @ApiProperty({ type: String, example: 'en' })
  @LanguageCode()
  code: string;
}

export class LanguageDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) name: string;
  @ApiProperty({ type: String }) nativeName: string;
  @ApiProperty({ type: String }) code: string;
  @ApiProperty({ type: [LanguageLevelDto] }) levels: LanguageLevelDto[];
  @ApiProperty({ type: Boolean }) isActive: boolean;
  @ApiProperty({ type: Date }) createdAt: Date;
  @ApiProperty({ type: Date }) updatedAt: Date;

  static from(row: Omit<Language, 'referenceVersion'>): LanguageDto {
    return {
      id: row._id.toHexString(),
      name: row.name,
      nativeName: row.nativeName,
      code: row.code,
      levels: row.levels.map(({ code, label, sortOrder }) => ({
        code,
        label,
        sortOrder,
      })),
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

export class LanguagePageDto {
  @ApiProperty({ type: [LanguageDto] }) items: LanguageDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}
