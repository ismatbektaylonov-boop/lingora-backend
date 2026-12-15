import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { isObjectIdOrHexString } from 'mongoose';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser } from '../../common/current-user.decorator.js';
import type { Configuration } from '../../config/environment.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UserRole, UserStatus } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(ConfigService) config: ConfigService<Configuration>,
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {
    const { accessSecret, issuer, audience } = config.getOrThrow('auth', {
      infer: true,
    });
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: accessSecret,
      issuer,
      audience,
      algorithms: ['HS256'],
      ignoreExpiration: false,
    });
  }

  async validate(
    payload: Partial<Record<'sub' | 'sid' | 'role' | 'exp', unknown>>,
  ): Promise<AuthenticatedUser> {
    const { sub, sid, role, exp } = payload;
    if (
      typeof sub !== 'string' ||
      !isObjectIdOrHexString(sub) ||
      typeof sid !== 'string' ||
      !isObjectIdOrHexString(sid) ||
      typeof exp !== 'number' ||
      !Number.isFinite(exp) ||
      (role !== UserRole.ADMIN && role !== UserRole.USER)
    ) {
      throw new UnauthorizedException();
    }

    const [user, session] = await Promise.all([
      this.users.findById(sub),
      this.sessions.findActive(sid, sub),
    ]);
    if (
      !user ||
      !session ||
      user.status !== UserStatus.ACTIVE ||
      user.sessionVersion !== session.userSessionVersion
    ) {
      throw new UnauthorizedException();
    }

    return { userId: sub, sessionId: sid, role: user.role };
  }
}
