import { validateEnvironment } from './environment.js';

const MONGODB_URI = 'mongodb://127.0.0.1:27017/another-database';

describe('environment configuration', () => {
  it('uses the development defaults and selects the Lingora database', () => {
    const config = validateEnvironment({ MONGODB_URI });

    expect(config.app).toEqual({
      port: 4000,
      corsOrigins: ['http://localhost:3000', 'http://localhost:5173'],
      swaggerEnabled: true,
    });
    expect(config.database.uri).toBe(MONGODB_URI);
    expect(config.database.options.dbName).toBe('Lingora');
  });

  it('defaults to a closed CORS policy and disables Swagger in production', () => {
    const { app } = validateEnvironment({
      MONGODB_URI,
      NODE_ENV: 'production',
    });

    expect(app.corsOrigins).toEqual([]);
    expect(app.swaggerEnabled).toBe(false);
  });

  it('parses production environment overrides', () => {
    const { app } = validateEnvironment({
      MONGODB_URI: 'mongodb+srv://cluster.example.test/',
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ALLOWED_ORIGINS:
        'https://app.example.test/, https://admin.example.test',
      SWAGGER_ENABLED: 'true',
    });

    expect(app).toEqual({
      port: 8080,
      corsOrigins: ['https://app.example.test', 'https://admin.example.test'],
      swaggerEnabled: true,
    });
  });

  it('allows opting out of development CORS and Swagger defaults', () => {
    const { app } = validateEnvironment({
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
  ])('rejects invalid %s values (%s)', (name, value) => {
    expect(() => validateEnvironment({ MONGODB_URI, [name]: value })).toThrow(
      name,
    );
  });

  it('requires a nonempty MongoDB connection URI', () => {
    for (const uri of [undefined, '  ']) {
      expect(() => validateEnvironment({ MONGODB_URI: uri })).toThrow(
        'MONGODB_URI is required.',
      );
    }
  });

  it('reports malformed MongoDB URIs without including their value', () => {
    expect(() => validateEnvironment({ MONGODB_URI: 'mongodb:///' })).toThrow(
      /^MONGODB_URI must be a valid MongoDB connection URI\.$/,
    );
  });
});
