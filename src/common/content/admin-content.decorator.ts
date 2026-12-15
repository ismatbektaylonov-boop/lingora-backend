import { applyDecorators, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserRole } from '../../modules/users/user.schema.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { RolesGuard, Roles } from '../guards/roles.guard.js';

export function AdminContent(tag: string) {
  return applyDecorators(
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles(UserRole.ADMIN),
    ApiTags(tag),
    ApiBearerAuth(),
    ApiUnauthorizedResponse(),
    ApiForbiddenResponse(),
    ApiNotFoundResponse({ description: 'Content resource not found.' }),
    ApiBadRequestResponse({ description: 'Invalid content data or filters.' }),
    ApiConflictResponse({
      description: 'Duplicate identifier or content state conflict.',
    }),
  );
}
