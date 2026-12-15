import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ContentSlug,
  ImageUrl,
  PaginationDto,
  TrimmedText,
} from '../../../common/content/content.dto.js';
import type { Category } from '../category.schema.js';

export class CreateCategoryDto {
  @ApiProperty({ type: String, example: 'Daily Life' })
  @TrimmedText(100)
  name: string;

  @ApiProperty({ type: String, example: 'daily-life' })
  @ContentSlug()
  slug: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @TrimmedText(2000)
  description?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  @IsOptional()
  @ImageUrl()
  imageUrl?: string | null;

  @ApiPropertyOptional({ type: Boolean, default: true })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: Number, minimum: 0, default: 0 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  sortOrder?: number;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto, {
  skipNullProperties: false,
}) {}

export class CategorySlugParamDto {
  @ApiProperty({ type: String, example: 'daily-life' })
  @ContentSlug()
  slug: string;
}

export class CategoryDto {
  @ApiProperty({ type: String }) id: string;
  @ApiProperty({ type: String }) name: string;
  @ApiProperty({ type: String }) slug: string;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ type: String, nullable: true }) imageUrl: string | null;
  @ApiProperty({ type: Boolean }) isActive: boolean;
  @ApiProperty({ type: Number }) sortOrder: number;
  @ApiProperty({ type: Date }) createdAt: Date;
  @ApiProperty({ type: Date }) updatedAt: Date;

  static from(row: Omit<Category, 'referenceVersion'>): CategoryDto {
    return {
      id: row._id.toHexString(),
      name: row.name,
      slug: row.slug,
      description: row.description,
      imageUrl: row.imageUrl,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

export class CategoryPageDto {
  @ApiProperty({ type: [CategoryDto] }) items: CategoryDto[];
  @ApiProperty({ type: PaginationDto }) pagination: PaginationDto;
}
