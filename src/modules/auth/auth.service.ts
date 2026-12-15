import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SessionsService } from '../sessions/sessions.service.js';
import { UserProfileDto } from '../users/dto/user-profile.dto.js';
import { hashPassword, PasswordService } from '../users/password.service.js';
import { UserStatus, type User } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import type { LoginDto, RegisterDto } from './dto/credentials.dto.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async register(input: RegisterDto) {
    if (await this.users.findByEmail(input.email)) {
      throw new ConflictException('Email is already registered.');
    }

    const user = await this.users.createUser({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    });
    return this.startSession(user);
  }

  async login(input: LoginDto) {
    const user = await this.users.findByEmail(input.email, true);
    const matches = await this.passwords.verify(
      input.password,
      user?.passwordHash,
    );
    if (!user || !matches || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const updatedUser = await this.users.updateLastLogin(
      user._id.toHexString(),
      user.sessionVersion,
    );
    if (!updatedUser)
      throw new UnauthorizedException('Invalid email or password.');
    return this.startSession(updatedUser);
  }

  async refresh(token: string) {
    const session = await this.sessions.findByRefreshToken(token);
    const user =
      session && (await this.users.findById(session.userId.toHexString()));
    if (
      !session ||
      !user ||
      user.status !== UserStatus.ACTIVE ||
      user.sessionVersion !== session.userSessionVersion
    ) {
      throw new UnauthorizedException();
    }

    const refresh = await this.sessions.rotate(session._id, token);
    if (!refresh) throw new UnauthorizedException();
    const accessToken = await this.issueAccessToken(user, refresh.sessionId);
    return { accessToken, refresh };
  }

  private async startSession(user: Omit<User, 'passwordHash'>) {
    const refresh = await this.sessions.create(user._id, user.sessionVersion);
    const accessToken = await this.issueAccessToken(user, refresh.sessionId);
    return { user: UserProfileDto.from(user), accessToken, refresh };
  }

  private issueAccessToken(
    user: Pick<User, '_id' | 'role'>,
    sessionId: string,
  ): Promise<string> {
    return this.jwt.signAsync(
      { sub: user._id.toHexString(), sid: sessionId, role: user.role },
      { jwtid: randomUUID() },
    );
  }
}
