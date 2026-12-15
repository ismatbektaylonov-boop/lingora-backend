import { validateEnvironment } from './environment.js';
import { randomBytes } from 'node:crypto';

const MONGODB_URI = 'mongodb://127.0.0.1:27017/another-database';
const JWT_ACCESS_SECRET = randomBytes(32).toString('hex');
const validate = (env: NodeJS.ProcessEnv) =>
  validateEnvironment({ JWT_ACCESS_SECRET, ...env });

describe('environment configuration', () => {
  it('uses the development defaults and selects the Lingora database', () => {
    const config = validate({ MONGODB_URI });

    expect(config.app).toEqual({
      port: 4000,
      corsOrigins: ['http://localhost:3000', 'http://localhost:5173'],
      swaggerEnabled: true,
    });
    expect(config.database.uri).toBe(MONGODB_URI);
    expect(config.database.options.dbName).toBe('Lingora');
    expect(config.auth).toEqual({
      accessSecret: JWT_ACCESS_SECRET,
      accessTtlSeconds: 900,
      issuer: 'lingora-backend',
      audience: 'lingora-client',
      refreshTtlMs: 7 * 86400000,
    });
  });

  it('defaults to a closed CORS policy and disables Swagger in production', () => {
    const { app } = validate({
      MONGODB_URI,
      NODE_ENV: 'production',
    });

    expect(app.corsOrigins).toEqual([]);
    expect(app.swaggerEnabled).toBe(false);
  });

  it('parses production environment overrides', () => {
    const { app, auth } = validate({
      MONGODB_URI: 'mongodb+srv://cluster.example.test/',
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ALLOWED_ORIGINS:
        'https://app.example.test/, https://admin.example.test',
      SWAGGER_ENABLED: 'true',
      JWT_ACCESS_TTL_SECONDS: '600',
      JWT_ISSUER: 'test-api',
      JWT_AUDIENCE: 'test-client',
      REFRESH_TOKEN_TTL_DAYS: '3',
    });
    expect(auth).toMatchObject({
      accessTtlSeconds: 600,
      issuer: 'test-api',
      audience: 'test-client',
      refreshTtlMs: 3 * 86400000,
    });

    expect(app).toEqual({
      port: 8080,
      corsOrigins: ['https://app.example.test', 'https://admin.example.test'],
      swaggerEnabled: true,
    });
  });

  it('allows opting out of development CORS and Swagger defaults', () => {
    const { app } = validate({
      MONGODB_URI,
      CORS_ALLOWED_ORIGINS: '',
      SWAGGER_ENABLED: 'false',
    });

    expect(app.corsOrigins).toEqual([]);
    expect(app.swaggerEnabled).toBe(false);
  });

  it.each([
    ['NODE_ENV', 'staging'],
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', '4e3'],
    ['PORT', '4000.5'],
    ['SWAGGER_ENABLED', 'yes'],
    ['CORS_ALLOWED_ORIGINS', '*'],
    ['CORS_ALLOWED_ORIGINS', 'https://*.example.test'],
    ['CORS_ALLOWED_ORIGINS', 'https://app.example.test/path'],
    ['CORS_ALLOWED_ORIGINS', 'ftp://app.example.test'],
    ['JWT_ACCESS_SECRET', 'short'],
    ['JWT_ACCESS_TTL_SECONDS', '0'],
    ['JWT_ISSUER', ''],
    ['JWT_AUDIENCE', 'has spaces'],
    ['REFRESH_TOKEN_TTL_DAYS', '1.5'],
  ])('rejects invalid %s values (%s)', (name, value) => {
    expect(() => validate({ MONGODB_URI, [name]: value })).toThrow(name);
  });

  it('requires a nonempty MongoDB connection URI', () => {
    for (const uri of [undefined, '  ']) {
      expect(() => validate({ MONGODB_URI: uri })).toThrow(
        'MONGODB_URI is required.',
      );
    }
  });

  it('reports malformed MongoDB URIs without including their value', () => {
    expect(() => validate({ MONGODB_URI: 'mongodb:///' })).toThrow(
      /^MONGODB_URI must be a valid MongoDB connection URI\.$/,
    );
  });

  it('requires a signing secret independently of admin credentials', () => {
    expect(() => validateEnvironment({ MONGODB_URI })).toThrow(
      'JWT_ACCESS_SECRET',
    );
  });
});
