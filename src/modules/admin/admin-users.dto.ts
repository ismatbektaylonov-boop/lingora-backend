import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, Max, Min } from 'class-validator';
import { UserProfileDto } from '../users/dto/user-profile.dto.js';
import { UserStatus } from '../users/user.schema.js';

export class UsersPaginationDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 10000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class UsersPageDto {
  @ApiProperty({ type: [UserProfileDto] })
  items: UserProfileDto[];

  @ApiProperty({ type: Number })
  total: number;

  @ApiProperty({ type: Number })
  page: number;

  @ApiProperty({ type: Number })
  limit: number;
}

export class UserIdParamDto {
  @ApiProperty({ type: String, description: 'MongoDB ObjectId.' })
  @IsMongoId()
  id: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status: UserStatus;
}
