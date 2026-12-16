import { ApiProperty } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/content/content.dto.js';

class ProgressCatalogLanguageDto {
  @ApiProperty({ type: String }) code: string;
  @ApiProperty({ type: String }) name: string;
}

class ProgressCatalogCategoryDto {
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: String }) name: string;
}

class ProgressSceneDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: String }) title: string;
  @ApiProperty({ type: ProgressCatalogLanguageDto })
  language: ProgressCatalogLanguageDto;
  @ApiProperty({ type: ProgressCatalogCategoryDto })
  category: ProgressCatalogCategoryDto;
  @ApiProperty({ type: String }) level: string;
}

export class LessonProgressDto {
  @ApiProperty({ type: ProgressSceneDto }) scene: ProgressSceneDto;
  @ApiProperty({ type: Number }) totalExercises: number;
  @ApiProperty({ type: Number }) attemptedExercises: number;
  @ApiProperty({ type: Number }) correctExercises: number;
  @ApiProperty({ type: Number }) attemptCount: number;
  @ApiProperty({ type: Boolean }) completed: boolean;
  @ApiProperty({ type: Date, nullable: true }) lastAttemptAt: Date | null;
}

export class LessonProgressPageDto {
  @ApiProperty({ type: [LessonProgressDto] }) items: LessonProgressDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}
