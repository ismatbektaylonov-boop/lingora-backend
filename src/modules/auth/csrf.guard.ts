import {
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Configuration } from '../../config/environment.js';

import { CSRF_HEADER } from './auth.constants.js';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    @Inject(ConfigService)
    private readonly config: ConfigService<Configuration>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.get('Origin');
    const origins = this.config.getOrThrow('app.corsOrigins', { infer: true });
    if (
      !origin ||
      !origins.includes(origin) ||
      request.get(CSRF_HEADER) !== '1'
    ) {
      throw new ForbiddenException(
        'Untrusted request origin or missing CSRF header.',
      );
    }
    return true;
  }
}
