import { ApiProperty } from '@nestjs/swagger';
import { UserProfileDto } from '../../users/dto/user-profile.dto.js';

export class AccessTokenDto {
  @ApiProperty({ type: String, description: 'Use as a Bearer token.' })
  accessToken: string;
}

export class AuthResponseDto extends AccessTokenDto {
  @ApiProperty({ type: UserProfileDto })
  user: UserProfileDto;
}
