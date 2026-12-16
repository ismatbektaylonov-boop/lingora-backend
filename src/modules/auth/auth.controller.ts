import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { Configuration } from '../../config/environment.js';
import {
  SessionsService,
  type IssuedRefreshToken,
} from '../sessions/sessions.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { CSRF_HEADER, REFRESH_COOKIE } from './auth.constants.js';
import { CsrfGuard } from './csrf.guard.js';
import { AccessTokenDto, AuthResponseDto } from './dto/auth-response.dto.js';
import { LoginDto, RegisterDto } from './dto/credentials.dto.js';
import {
  RefreshCookieGuard,
  requireRefreshCookie,
} from './refresh-cookie.guard.js';

@ApiTags('Authentication')
@ApiHeader({
  name: CSRF_HEADER,
  required: true,
  description: 'Send the value 1 and an Origin on the configured allowlist.',
  schema: { type: 'string', enum: ['1'] },
})
@ApiForbiddenResponse({
  description: 'The Origin or CSRF header was rejected.',
})
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(ConfigService) config: ConfigService<Configuration>,
  ) {
    this.cookieOptions = {
      httpOnly: true,
      secure: config.getOrThrow('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth',
    };
  }

  @Post('register')
  @UseGuards(CsrfGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiCreatedResponse({
    type: AuthResponseDto,
    description: 'Account created and refresh cookie set.',
  })
  @ApiBadRequestResponse({ description: 'Invalid registration data.' })
  @ApiConflictResponse({ description: 'The email is already registered.' })
  @ApiTooManyRequestsResponse()
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const { user, accessToken, refresh } = await this.auth.register(body);
    this.setRefreshCookie(response, refresh);
    return { user, accessToken };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(CsrfGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({
    type: AuthResponseDto,
    description: 'Signed in and refresh cookie set.',
  })
  @ApiBadRequestResponse({ description: 'Invalid login data.' })
  @ApiUnauthorizedResponse({
    description: 'Invalid credentials or blocked account.',
  })
  @ApiTooManyRequestsResponse()
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const { user, accessToken, refresh } = await this.auth.login(body);
    this.setRefreshCookie(response, refresh);
    return { user, accessToken };
  }

  @Post('refresh')
  @HttpCode(200)
  @UseGuards(CsrfGuard, RefreshCookieGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({
    summary: 'Rotate the refresh cookie and issue a new access token',
  })
  @ApiOkResponse({
    type: AccessTokenDto,
    description: 'Access token issued and refresh cookie rotated.',
  })
  @ApiUnauthorizedResponse({
    description: 'The refresh token or session is invalid.',
  })
  @ApiTooManyRequestsResponse()
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenDto> {
    const token = requireRefreshCookie(request);
    const { accessToken, refresh } = await this.auth.refresh(token);
    this.setRefreshCookie(response, refresh);
    return { accessToken };
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, CsrfGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse({
    description:
      'The current session was revoked and the refresh cookie cleared.',
  })
  @ApiUnauthorizedResponse()
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.revoke(user.sessionId, user.userId);
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions);
  }

  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, CsrfGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse({
    description:
      'All previous sessions were revoked and the refresh cookie cleared.',
  })
  @ApiUnauthorizedResponse()
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.users.revokeAllSessions(user.userId);
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions);
  }

  private setRefreshCookie(
    response: Response,
    refresh: IssuedRefreshToken,
  ): void {
    response.setHeader('Cache-Control', 'no-store');
    response.cookie(REFRESH_COOKIE, refresh.token, {
      ...this.cookieOptions,
      expires: refresh.expiresAt,
    });
  }
}
