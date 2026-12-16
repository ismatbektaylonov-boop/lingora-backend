import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { STATES } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/common/configure-app.js';

describe('Lingora API (e2e)', () => {
  let app: INestApplication<App> | undefined;
  const frontendOrigin = 'https://app.example.test';
  const adminOrigin = 'https://admin.example.test';
  const command = vi.fn().mockResolvedValue({ ok: 1 });
  const connection = {
    models: {
      User: {},
      Session: {},
      Language: {},
      Category: {},
      Scene: {},
      Dialogue: {},
      LessonAttempt: {},
    },
    asPromise: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
    readyState: STATES.connected,
    db: { command },
  };

  beforeAll(async () => {
    vi.stubEnv('MONGODB_URI', 'mongodb://127.0.0.1:27017');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PORT', '4000');
    vi.stubEnv('CORS_ALLOWED_ORIGINS', `${frontendOrigin},${adminOrigin}`);
    vi.stubEnv('SWAGGER_ENABLED', 'true');
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(32).toString('hex'));

    const { AppModule } = await import('../src/app.module.js');
    connection.asPromise.mockResolvedValue(connection);
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getConnectionToken())
      .useValue(connection)
      .compile();

    app = moduleFixture.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    command.mockClear();
    connection.readyState = STATES.connected;
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  function api() {
    if (!app) throw new Error('The test application did not initialize.');
    return request(app.getHttpServer());
  }

  it('reports process liveness without calling MongoDB', async () => {
    connection.readyState = STATES.disconnected;

    await api().get('/api/v1/health').expect(200, { status: 'ok' });
    expect(command).not.toHaveBeenCalled();
  });

  it('reports readiness after a successful ping', async () => {
    await api().get('/api/v1/health/ready').expect(200, { status: 'ready' });
    expect(command).toHaveBeenCalledWith({ ping: 1 }, { timeoutMS: 1000 });
  });

  it('returns 503 before pinging a disconnected database', async () => {
    connection.readyState = STATES.disconnected;

    await api()
      .get('/api/v1/health/ready')
      .expect(503, { status: 'unavailable' });
    expect(command).not.toHaveBeenCalled();
  });

  it('returns a generic 503 if the ping fails', async () => {
    command.mockRejectedValueOnce(new Error('internal database error details'));

    await api()
      .get('/api/v1/health/ready')
      .expect(503, { status: 'unavailable' });
  });

  it.each([frontendOrigin, adminOrigin])(
    'allows the configured origin %s',
    async (origin) => {
      await api()
        .options('/api/v1/health')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'GET')
        .expect(204)
        .expect('Access-Control-Allow-Origin', origin)
        .expect('Access-Control-Allow-Credentials', 'true');
    },
  );

  it('withholds CORS access from an unconfigured origin', async () => {
    const response = await api()
      .get('/api/v1/health')
      .set('Origin', 'https://other.example.test')
      .expect(200);

    expect(response.headers).not.toHaveProperty('access-control-allow-origin');
    expect(response.headers).not.toHaveProperty(
      'access-control-allow-credentials',
    );
  });

  it('serves Swagger outside the API prefix with both health routes documented', async () => {
    await api().get('/api/docs/').expect(200).expect('Content-Type', /html/);
    const response = await api().get('/api/docs-json').expect(200);

    expect(response.body).toMatchObject({
      info: { title: 'Lingora Backend', version: '1.0' },
      paths: {
        '/api/v1/health': { get: { responses: { '200': expect.any(Object) } } },
        '/api/v1/health/ready': {
          get: { responses: { '503': expect.any(Object) } },
        },
      },
    });
  });
  it('documents auth DTOs, cookie and Bearer authentication, and admin routes', async () => {
    const response = await api().get('/api/docs-json').expect(200);

    expect(response.body).toMatchObject({
      components: {
        securitySchemes: {
          bearer: { scheme: 'bearer' },
          lingora_refresh: { in: 'cookie', name: 'lingora_refresh' },
        },
        schemas: {
          RegisterDto: {
            properties: {
              name: { type: 'string' },
              email: { format: 'email' },
              password: { writeOnly: true },
            },
          },
        },
      },
      paths: {
        '/api/v1/auth/register': { post: { requestBody: expect.any(Object) } },
        '/api/v1/auth/refresh': {
          post: { security: [{ lingora_refresh: [] }] },
        },
        '/api/v1/users/me': { get: { security: [{ bearer: [] }] } },
        '/api/v1/admin/users/{id}/status': {
          patch: { security: [{ bearer: [] }] },
        },
      },
    });
  });
});
