import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { UpdatePasswordDto } from './dto/update-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UserProfileDto } from './dto/user-profile.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  @ApiOkResponse({ type: UserProfileDto })
  async getProfile(
    @CurrentUser() principal: AuthenticatedUser,
  ): Promise<UserProfileDto> {
    const user = await this.users.findById(principal.userId);
    if (!user) throw new UnauthorizedException();
    return UserProfileDto.from(user);
  }

  @Patch()
  @ApiOkResponse({ type: UserProfileDto })
  @ApiBadRequestResponse({ description: 'Invalid profile data.' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateProfileDto,
  ): Promise<UserProfileDto> {
    return this.users.updateProfile(user.userId, body.name);
  }

  @Patch('password')
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Password changed. All previous sessions must sign in again.',
  })
  @ApiBadRequestResponse({ description: 'Invalid password data.' })
  @ApiUnauthorizedResponse({
    description: 'The session or the current password is invalid.',
  })
  updatePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdatePasswordDto,
  ): Promise<void> {
    return this.users.updatePassword(
      user.userId,
      body.currentPassword,
      body.newPassword,
    );
  }
}
