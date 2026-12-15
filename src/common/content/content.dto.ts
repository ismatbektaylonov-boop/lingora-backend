import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const languagePattern = /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const levelPattern = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

export function TrimmedText(max: number) {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    Matches(/\S/),
    MaxLength(max),
  );
}

export function LanguageCode() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsString(),
    Matches(languagePattern),
    MaxLength(35),
  );
}

export function ContentSlug() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsString(),
    Matches(slugPattern),
    MaxLength(120),
  );
}

export function LevelCode() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toUpperCase() : value,
    ),
    IsString(),
    Matches(levelPattern),
    MaxLength(32),
  );
}

export function ImageUrl() {
  return applyDecorators(
    IsString(),
    MaxLength(2048),
    IsUrl({
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
      disallow_auth: true,
    }),
  );
}

export class ContentIdDto {
  @ApiProperty({ type: String })
  @IsMongoId()
  id: string;
}

export class PageNumberDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 10000, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;
}

export class AdminPageQueryDto extends PageNumberDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class PaginationDto {
  @ApiProperty({ type: Number })
  page: number;

  @ApiProperty({ type: Number })
  limit: number;

  @ApiProperty({ type: Number })
  total: number;

  @ApiProperty({ type: Number })
  totalPages: number;
}

export function paginate<T>(
  items: T[],
  page: number,
  limit: number,
  total: number,
) {
  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
