import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  AdminPageQueryDto,
  ContentSlug,
  ImageUrl,
  LanguageCode,
  LevelCode,
  PageNumberDto,
  PaginationDto,
  TrimmedText,
} from '../../../common/content/content.dto.js';
import { SceneStatus, VideoProvider, type Scene } from '../scene.schema.js';
import { sceneDuration, youtubeIdPattern } from '../video-source.js';

export class VideoSourceDto {
  @ApiProperty({ enum: VideoProvider })
  @IsEnum(VideoProvider)
  provider: VideoProvider;

  @ApiProperty({
    type: String,
    minLength: 11,
    maxLength: 11,
    example: 'Fictional01',
    description: 'YouTube identifier format only.',
  })
  @IsString()
  @Matches(youtubeIdPattern)
  videoId: string;

  @ApiProperty({ type: Number, minimum: 0, example: 120000 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  startMs: number;

  @ApiProperty({ type: Number, minimum: 1, example: 160000 })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  endMs: number;
}

export class CreateSceneDto {
  @ApiProperty({ type: String, example: 'A Conversation at the Cafe' })
  @TrimmedText(160)
  title: string;

  @ApiPropertyOptional({
    type: String,
    example: 'a-conversation-at-the-cafe',
    description:
      'Generated from the title if omitted. Immutable after first publication.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @ContentSlug()
  slug?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @TrimmedText(4000)
  description?: string | null;

  @ApiProperty({ type: String })
  @IsMongoId()
  languageId: string;

  @ApiProperty({ type: String })
  @IsMongoId()
  categoryId: string;

  @ApiProperty({
    type: String,
    example: 'A2',
    description: 'A difficulty code defined by the selected language.',
  })
  @LevelCode()
  level: string;

  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  @IsOptional()
  @ImageUrl()
  thumbnailUrl?: string | null;

  @ApiProperty({ type: VideoSourceDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => VideoSourceDto)
  video: VideoSourceDto;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @TrimmedText(2000)
  sourceAttribution?: string | null;

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description: 'Administrator attestation of usage rights.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  rightsConfirmed?: boolean;
}

export class UpdateSceneDto extends PartialType(CreateSceneDto, {
  skipNullProperties: false,
}) {}

export class SceneSlugParamDto {
  @ApiProperty({ type: String, example: 'a-conversation-at-the-cafe' })
  @ContentSlug()
  slug: string;
}

class SceneFiltersDto {
  @ApiPropertyOptional({ type: String, example: 'en' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @LanguageCode()
  language?: string;

  @ApiPropertyOptional({ type: String, example: 'daily-life' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @ContentSlug()
  category?: string;

  @ApiPropertyOptional({ type: String, example: 'A2' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @LevelCode()
  level?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 100,
    description: 'Case-insensitive literal title substring.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @TrimmedText(100)
  search?: string;
}

export const sceneSortOptions = ['newest', 'oldest', 'title'] as const;

export class PublicSceneQueryDto extends IntersectionType(
  PageNumberDto,
  SceneFiltersDto,
) {
  @ApiPropertyOptional({ type: Number, default: 12, minimum: 1, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 12;

  @ApiPropertyOptional({ enum: [...sceneSortOptions], default: 'newest' })
  @IsIn(sceneSortOptions)
  sort: (typeof sceneSortOptions)[number] = 'newest';
}

export class AdminSceneQueryDto extends IntersectionType(
  AdminPageQueryDto,
  SceneFiltersDto,
) {
  @ApiPropertyOptional({ enum: SceneStatus })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(SceneStatus)
  status?: SceneStatus;
}

export class AdminSceneDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) title: string;
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ type: String }) languageId: string;
  @ApiProperty({ type: String }) categoryId: string;
  @ApiProperty({ type: String }) level: string;
  @ApiProperty({ type: String, nullable: true }) thumbnailUrl: string | null;
  @ApiProperty({ type: VideoSourceDto }) video: VideoSourceDto;
  @ApiProperty({ type: Number }) durationMs: number;
  @ApiProperty({ type: String, nullable: true }) sourceAttribution:
    string | null;
  @ApiProperty({ type: Boolean }) rightsConfirmed: boolean;
  @ApiProperty({ enum: SceneStatus }) status: SceneStatus;
  @ApiProperty({ type: String }) createdBy: string;
  @ApiProperty({ type: Date, nullable: true }) publishedAt: Date | null;
  @ApiProperty({ type: Date }) createdAt: Date;
  @ApiProperty({ type: Date }) updatedAt: Date;

  static from(
    row: Omit<Scene, 'revision' | 'publishedDialogueCount'>,
  ): AdminSceneDto {
    return {
      id: row._id.toHexString(),
      title: row.title,
      slug: row.slug,
      description: row.description,
      languageId: row.languageId.toHexString(),
      categoryId: row.categoryId.toHexString(),
      level: row.level,
      thumbnailUrl: row.thumbnailUrl,
      video: row.video,
      durationMs: sceneDuration(row.video),
      sourceAttribution: row.sourceAttribution,
      rightsConfirmed: row.rightsConfirmed,
      status: row.status,
      createdBy: row.createdBy.toHexString(),
      publishedAt: row.publishedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

class SceneLanguageDto {
  @ApiProperty({ type: String }) code: string;
  @ApiProperty({ type: String }) name: string;
}

class SceneCategoryDto {
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: String }) name: string;
}

export class PublicSceneDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) title: string;
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: SceneLanguageDto }) language: SceneLanguageDto;
  @ApiProperty({ type: SceneCategoryDto }) category: SceneCategoryDto;
  @ApiProperty({ type: String }) level: string;
  @ApiProperty({ type: String, nullable: true }) thumbnailUrl: string | null;
  @ApiProperty({ type: Number }) durationMs: number;
  @ApiProperty({ type: Number }) dialogueCount: number;
}

export class PublicSceneDetailDto extends PublicSceneDto {
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ type: VideoSourceDto }) video: VideoSourceDto;
  @ApiProperty({ type: String, nullable: true }) sourceAttribution:
    string | null;
}

export class PublicScenePageDto {
  @ApiProperty({ type: [PublicSceneDto] }) items: PublicSceneDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}

export class AdminScenePageDto {
  @ApiProperty({ type: [AdminSceneDto] }) items: AdminSceneDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}
