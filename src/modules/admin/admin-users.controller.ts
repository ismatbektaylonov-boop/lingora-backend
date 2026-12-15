import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { UserProfileDto } from '../users/dto/user-profile.dto.js';
import { UserRole } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import {
  UpdateUserStatusDto,
  UserIdParamDto,
  UsersPageDto,
  UsersPaginationDto,
} from './admin-users.dto.js';

@ApiTags('Admin Users')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  @ApiOkResponse({ type: UsersPageDto })
  @ApiBadRequestResponse({ description: 'Invalid pagination parameters.' })
  findAll(@Query() query: UsersPaginationDto): Promise<UsersPageDto> {
    return this.users.findAll(query.page, query.limit);
  }

  @Patch(':id/status')
  @ApiOkResponse({ type: UserProfileDto })
  @ApiBadRequestResponse({ description: 'Invalid ObjectId or status.' })
  @ApiNotFoundResponse({ description: 'Regular user not found.' })
  updateStatus(
    @Param() params: UserIdParamDto,
    @Body() body: UpdateUserStatusDto,
  ): Promise<UserProfileDto> {
    return this.users.updateStatus(params.id, body.status);
  }
}
