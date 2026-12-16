import { createHash, randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import {
  ThrottlerStorage,
  type ThrottlerStorageService,
} from '@nestjs/throttler';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import type { Model } from 'mongoose';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/common/configure-app.js';
import { CSRF_HEADER } from '../src/modules/auth/auth.constants.js';
import {
  SESSION_MODEL,
  type Session,
} from '../src/modules/sessions/session.schema.js';
import { hashPassword } from '../src/modules/users/password.service.js';
import {
  USER_MODEL,
  UserRole,
  UserStatus,
  type User,
} from '../src/modules/users/user.schema.js';

const origin = 'https://app.example.test';
const auth = '/api/v1/auth';
const profile = '/api/v1/users/me';
const admin = '/api/v1/admin/users';
const email = 'learner@example.test';
const password = 'long 한국어 passphrase!  ';
const signingSecret = randomBytes(32).toString('hex');

function readCookie(response: Response): string {
  const headers: unknown = response.headers['set-cookie'];
  if (!Array.isArray(headers) || typeof headers[0] !== 'string') {
    throw new Error('Expected a refresh cookie');
  }
  return headers[0];
}

function cookieValue(response: Response): string {
  return readCookie(response).split(';')[0];
}

function hashFromCookie(cookie: string): string {
  return createHash('sha256')
    .update(cookie.slice(cookie.indexOf('=') + 1))
    .digest('hex');
}

function toJwt(response: Response): string {
  const body = response.body as { accessToken?: unknown };
  if (typeof body.accessToken !== 'string')
    throw new Error('Expected an access token');
  return body.accessToken;
}

describe('Authentication and authorization (e2e)', () => {
  let database: MongoMemoryServer | undefined;
  let app: INestApplication<App> | undefined;
  let users: Model<User>;
  let sessions: Model<Session>;
  let jwt: JwtService;

  beforeAll(async () => {
    // Always point the app at a new loopback-only database.
    database = new MongoMemoryServer({
      binary: { version: '8.0.18' },
      instance: { dbName: 'Lingora' },
    });
    await database.start();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PORT', '4000');
    vi.stubEnv('MONGODB_URI', database.getUri());
    vi.stubEnv('CORS_ALLOWED_ORIGINS', origin);
    vi.stubEnv('SWAGGER_ENABLED', 'false');
    vi.stubEnv('JWT_ACCESS_SECRET', signingSecret);
    vi.stubEnv('JWT_ACCESS_TTL_SECONDS', '900');
    vi.stubEnv('JWT_ISSUER', 'lingora-backend');
    vi.stubEnv('JWT_AUDIENCE', 'lingora-client');
    vi.stubEnv('REFRESH_TOKEN_TTL_DAYS', '7');

    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    users = app.get(getModelToken(USER_MODEL));
    sessions = app.get(getModelToken(SESSION_MODEL));
    jwt = app.get(JwtService);
    await users.db.asPromise();
    await Promise.all([users.init(), sessions.init()]);
  }, 120_000);

  beforeEach(async () => {
    await Promise.all([users.deleteMany(), sessions.deleteMany()]);
    app?.get<ThrottlerStorageService>(ThrottlerStorage).onApplicationShutdown();
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await database?.stop();
      vi.unstubAllEnvs();
    }
  });

  function api() {
    if (!app) throw new Error('Expected initialized API');
    return request(app.getHttpServer());
  }

  function authRequest(endpoint: string) {
    return api()
      .post(`${auth}/${endpoint}`)
      .set('Origin', origin)
      .set(CSRF_HEADER, '1');
  }

  async function register(address = email) {
    return authRequest('register')
      .send({ name: 'Example Learner', email: address, password })
      .expect(201);
  }

  async function login(address = email, suppliedPassword = password) {
    return authRequest('login')
      .send({ email: address, password: suppliedPassword })
      .expect(200);
  }

  function refresh(cookie: string) {
    return authRequest('refresh').set('Cookie', cookie);
  }

  async function adminSession() {
    const administrator = await users.create({
      name: 'Test Admin',
      email: 'admin@example.test',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    });
    const loginResponse = await login(administrator.email);
    return { id: administrator._id.toHexString(), token: toJwt(loginResponse) };
  }

  it('registers a normalized unverified USER with a secure host-only cookie and no credentials in the response', async () => {
    const response = await register('  LEARNER@Example.Test ');
    const accessToken = toJwt(response);
    const cookie = readCookie(response);
    expect(response.body).toMatchObject({
      user: {
        email,
        name: 'Example Learner',
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        avatar: null,
      },
    });
    expect(Object.keys(response.body)).toEqual(['user', 'accessToken']);
    expect(cookie).toMatch(/^lingora_refresh=[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('Expires=');
    expect(cookie).not.toContain('Domain=');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['access-control-allow-credentials']).toBe('true');

    const user = await users
      .findOne({ email })
      .select('+passwordHash')
      .orFail();
    const session = await sessions
      .findOne({ userId: user._id })
      .select('+refreshTokenHash')
      .orFail();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(session.refreshTokenHash).toBe(
      hashFromCookie(cookieValue(response)),
    );
    expect(await users.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { email: 1 }, unique: true }),
      ]),
    );
    expect(await sessions.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { expiresAt: 1 },
          expireAfterSeconds: 0,
        }),
      ]),
    );
    expect(
      (await users.findById(user._id).orFail()).passwordHash,
    ).toBeUndefined();
    expect(
      (await sessions.findById(session._id).orFail()).refreshTokenHash,
    ).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toContain('sessionVersion');
    expect(JSON.stringify(response.body)).not.toContain(
      session.refreshTokenHash,
    );
    expect(JSON.stringify(response.body)).not.toContain(
      cookieValue(response).split('=')[1],
    );
    expect(
      Object.keys(
        jwt.decode<{ sub: string; sid: string; role: string }>(accessToken),
      ).sort(),
    ).toEqual(['aud', 'exp', 'iat', 'iss', 'jti', 'role', 'sid', 'sub']);
  });

  it('rejects invalid registration data and mass assignment', async () => {
    await authRequest('register')
      .send({ name: 'A', email: 'wrong', password: 'short' })
      .expect(400);
    await authRequest('register')
      .send({
        name: 'Learner',
        email,
        password,
        role: 'ADMIN',
        status: 'ACTIVE',
      })
      .expect(400);
    expect(await users.countDocuments()).toBe(0);
  });

  it('returns one success and one conflict for concurrent duplicate registrations', async () => {
    const payload = { name: 'Example Learner', password };
    const results = await Promise.all([
      authRequest('register').send({ ...payload, email }),
      authRequest('register').send({
        ...payload,
        email: 'LEARNER@example.test',
      }),
    ]);
    expect(results.map(({ status }) => status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    expect(await users.countDocuments()).toBe(1);
    expect(await sessions.countDocuments()).toBe(1);
  });

  it('logs in with the exact passphrase and creates an independent session', async () => {
    const first = await register();
    const second = await login(' LEARNER@example.test ');
    expect(second.body).toMatchObject({
      user: { lastLoginAt: expect.any(String) },
    });
    expect(cookieValue(second)).not.toBe(cookieValue(first));
    expect(await sessions.countDocuments()).toBe(2);
    await authRequest('login')
      .send({ email, password: password.trim() })
      .expect(401);
  });

  it('returns the same credentials error for a wrong password, missing account, and blocked user', async () => {
    await register();
    const wrong = await authRequest('login')
      .send({ email, password: 'wrong password' })
      .expect(401);
    const missing = await authRequest('login')
      .send({ email: 'missing@example.test', password })
      .expect(401);
    await users.updateOne({ email }, { $set: { status: UserStatus.BLOCKED } });
    const blocked = await authRequest('login')
      .send({ email, password })
      .expect(401);
    expect(missing.body).toEqual(wrong.body);
    expect(blocked.body).toEqual(wrong.body);
    expect(await sessions.countDocuments()).toBe(1);
  });

  it('protects the profile and allows changing the name only', async () => {
    const token = toJwt(await register());
    await api().get(profile).expect(401);
    await api().get(profile).auth(token, { type: 'bearer' }).expect(200);
    const updated = await api()
      .patch(profile)
      .auth(token, { type: 'bearer' })
      .send({ name: ' New Name ' })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: 'New Name',
      email,
      role: 'USER',
    });
    await api()
      .patch(profile)
      .auth(token, { type: 'bearer' })
      .send({
        name: 'Another',
        email: 'other@example.test',
        role: 'ADMIN',
        status: 'BLOCKED',
        avatar: 'test',
      })
      .expect(400);
  });

  it('rejects tokens with invalid signature, expiry, issuer, audience or algorithm', async () => {
    const token = toJwt(await register());
    const { sub, sid, role } = jwt.decode<{
      sub: string;
      sid: string;
      role: string;
    }>(token);
    const claims = { sub, sid, role };
    for (const options of [
      { secret: randomBytes(32).toString('hex') },
      { expiresIn: -1 },
      { issuer: 'different-issuer' },
      { audience: 'different-audience' },
      { algorithm: 'HS384' as const },
    ]) {
      const invalid = jwt.sign(claims, options);
      await api().get(profile).auth(invalid, { type: 'bearer' }).expect(401);
    }
  });

  it('rotates refresh tokens and revokes only the affected session if an old token is reused', async () => {
    const first = await register();
    const other = await login();
    const rotated = await refresh(cookieValue(first)).expect(200);
    const cookie = cookieValue(rotated);
    expect(cookie).not.toBe(cookieValue(first));
    expect(toJwt(rotated)).not.toBe(toJwt(first));
    expect(Object.keys(rotated.body)).toEqual(['accessToken']);

    await refresh(cookieValue(first)).expect(401);
    await refresh(cookie).expect(401);
    await api()
      .get(profile)
      .auth(toJwt(rotated), { type: 'bearer' })
      .expect(401);
    await api().get(profile).auth(toJwt(other), { type: 'bearer' }).expect(200);
  });

  it('allows one concurrent refresh to rotate and revokes the session when the same token is reused', async () => {
    const signedIn = await register();
    const responses = await Promise.all([
      refresh(cookieValue(signedIn)),
      refresh(cookieValue(signedIn)),
    ]);
    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
      [200, 401],
    );
    await api()
      .get(profile)
      .auth(toJwt(signedIn), { type: 'bearer' })
      .expect(401);
    expect(await sessions.countDocuments({ revokedAt: { $ne: null } })).toBe(1);
  });

  it('does not revoke sessions for a random invalid token and rejects expired sessions', async () => {
    const signedIn = await register();
    await refresh(
      `lingora_refresh=${randomBytes(32).toString('base64url')}`,
    ).expect(401);
    await api()
      .get(profile)
      .auth(toJwt(signedIn), { type: 'bearer' })
      .expect(200);
    await sessions.updateOne(
      { refreshTokenHash: hashFromCookie(cookieValue(signedIn)) },
      { $set: { expiresAt: new Date(Date.now() - 1) } },
    );
    await api()
      .get(profile)
      .auth(toJwt(signedIn), { type: 'bearer' })
      .expect(401);
    await refresh(cookieValue(signedIn)).expect(401);
  });

  it('logs out one device and clears the refresh cookie with matching flags', async () => {
    const first = await register();
    const other = await login();
    const response = await authRequest('logout')
      .auth(toJwt(first), { type: 'bearer' })
      .expect(204);
    expect(readCookie(response)).toMatch(/^lingora_refresh=;/);
    for (const flag of [
      'HttpOnly',
      'Secure',
      'SameSite=Lax',
      'Path=/api/v1/auth',
    ]) {
      expect(readCookie(response)).toContain(flag);
    }
    await api().get(profile).auth(toJwt(first), { type: 'bearer' }).expect(401);
    await refresh(cookieValue(first)).expect(401);
    await api().get(profile).auth(toJwt(other), { type: 'bearer' }).expect(200);
  });

  it('logs out all devices and immediately rejects their access and refresh tokens', async () => {
    const first = await register();
    const other = await login();
    await authRequest('logout-all').expect(401);
    await authRequest('logout-all')
      .auth(toJwt(first), { type: 'bearer' })
      .expect(204);
    for (const session of [first, other]) {
      await api()
        .get(profile)
        .auth(toJwt(session), { type: 'bearer' })
        .expect(401);
      await refresh(cookieValue(session)).expect(401);
    }
    await login();
  });

  it('requires the current password, changes it, and revokes every session', async () => {
    const first = await register();
    const other = await login();
    const newPassword = 'another long Unicode 변경 phrase';
    const path = `${profile}/password`;
    await api()
      .patch(path)
      .auth(toJwt(first), { type: 'bearer' })
      .send({
        currentPassword: 'wrong',
        newPassword,
      })
      .expect(401);
    await api().get(profile).auth(toJwt(first), { type: 'bearer' }).expect(200);
    await api()
      .patch(path)
      .auth(toJwt(first), { type: 'bearer' })
      .send({
        currentPassword: password,
        newPassword,
      })
      .expect(204);

    for (const session of [first, other]) {
      await api()
        .get(profile)
        .auth(toJwt(session), { type: 'bearer' })
        .expect(401);
      await refresh(cookieValue(session)).expect(401);
    }
    await authRequest('login').send({ email, password }).expect(401);
    await login(email, newPassword);
  });

  it('uses current database roles and lists users with safe pagination for admins only', async () => {
    const learner = await register();
    const administrator = await adminSession();
    await api().get(admin).expect(401);
    await api().get(admin).auth(toJwt(learner), { type: 'bearer' }).expect(403);
    await api()
      .patch(`${admin}/${administrator.id}/status`)
      .auth(toJwt(learner), { type: 'bearer' })
      .send({ status: 'BLOCKED' })
      .expect(403);
    const page = await api()
      .get(admin)
      .query({ page: 2, limit: 1 })
      .auth(administrator.token, { type: 'bearer' })
      .expect(200);
    expect(page.body).toMatchObject({
      page: 2,
      limit: 1,
      total: 2,
      items: [{ role: 'ADMIN' }],
    });
    expect(JSON.stringify(page.body)).not.toMatch(
      /passwordHash|sessionVersion|refreshToken/,
    );
    await api()
      .get(admin)
      .query({ limit: 101 })
      .auth(administrator.token, { type: 'bearer' })
      .expect(400);

    await users.updateOne(
      { _id: administrator.id },
      { $set: { role: UserRole.USER } },
    );
    await api()
      .get(admin)
      .auth(administrator.token, { type: 'bearer' })
      .expect(403);
  });

  it('blocks only regular users, revokes their sessions, and requires a new login after unblocking', async () => {
    const learner = await register();
    const administrator = await adminSession();
    const learnerId = (
      await users.findOne({ email }).orFail()
    )._id.toHexString();
    const change = (id: string, status: UserStatus) =>
      api()
        .patch(`${admin}/${id}/status`)
        .auth(administrator.token, { type: 'bearer' })
        .send({ status });

    await change('invalid-id', UserStatus.BLOCKED).expect(400);
    await change(administrator.id, UserStatus.BLOCKED).expect(404);
    await change(learnerId, UserStatus.BLOCKED).expect(200);
    await api()
      .get(profile)
      .auth(toJwt(learner), { type: 'bearer' })
      .expect(401);
    await refresh(cookieValue(learner)).expect(401);
    await change(learnerId, UserStatus.ACTIVE).expect(200);
    await api()
      .get(profile)
      .auth(toJwt(learner), { type: 'bearer' })
      .expect(401);
    await login();
  });

  it('rejects auth requests with no trusted Origin or custom CSRF header', async () => {
    const signedIn = await register();
    const cookie = cookieValue(signedIn);
    await api()
      .post(`${auth}/refresh`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .expect(403);
    await api()
      .post(`${auth}/refresh`)
      .set(CSRF_HEADER, '1')
      .set('Cookie', cookie)
      .expect(403);
    await api()
      .post(`${auth}/refresh`)
      .set('Origin', 'https://unknown.example.test')
      .set(CSRF_HEADER, '1')
      .set('Cookie', cookie)
      .expect(403);
    await refresh(cookie).expect(200);
  });

  it.each([
    ['register', 5, 400],
    ['login', 10, 400],
  ] as const)('rate limits %s', async (path, limit, status) => {
    for (let count = 0; count < limit; count++) {
      await authRequest(path).send({}).expect(status);
    }
    await authRequest(path).send({}).expect(429).expect('Retry-After', /\d+/);
  });

  it('reserves the refresh limit for requests that carry a refresh cookie', async () => {
    const signedIn = await register();

    for (let count = 0; count < 31; count++) {
      await authRequest('refresh').expect(401);
    }
    await refresh('lingora_refresh=').expect(401);

    const rotated = await refresh(cookieValue(signedIn)).expect(200);
    const invalidCookie = `lingora_refresh=${randomBytes(32).toString('base64url')}`;
    for (let count = 0; count < 29; count++) {
      await refresh(invalidCookie).expect(401);
    }
    await refresh(cookieValue(rotated))
      .expect(429)
      .expect('Retry-After', /\d+/);
    await authRequest('refresh').expect(401);
  });
});
