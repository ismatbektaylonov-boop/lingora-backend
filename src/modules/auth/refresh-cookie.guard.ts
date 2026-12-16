import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { REFRESH_COOKIE } from './auth.constants.js';

export function requireRefreshCookie(request: Request): string {
  const token: unknown = request.cookies?.[REFRESH_COOKIE];
  if (typeof token !== 'string' || token.length === 0) {
    throw new UnauthorizedException();
  }
  return token;
}

@Injectable()
export class RefreshCookieGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    requireRefreshCookie(context.switchToHttp().getRequest<Request>());
    return true;
  }
}
