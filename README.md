# Lingora Backend

Lingora is a language-learning platform. Its backend is a NestJS 12 modular monolith with MongoDB and a versioned REST API.

## Local setup

Use Node.js 22.12 or newer on the Node 22 line, or a newer supported LTS release. Use npm 11 via `npx` for dependency installation.

```bash
npx --yes npm@11 ci
cp .env.example .env
npm run start:dev
```

The example uses a local MongoDB instance at `127.0.0.1:27017`. Start your local MongoDB instance or set `MONGODB_URI` in `.env` to your existing database connection URI. The API listens on port `4000` by default and uses the `Lingora` database. Environment variables supplied by the process take precedence over `.env`.

For a production build, run `npm run build` and then `NODE_ENV=production npm run start:prod` with the production environment variables supplied by your environment. Store production credentials in your secret manager and keep local credentials in the Git-ignored `.env` file.

## Environment variables

| Variable | Default | Behavior |
| --- | --- | --- |
| `NODE_ENV` | `development` | Accepts `development`, `test`, or `production`. |
| `PORT` | `4000` | HTTP port from `1` to `65535`. |
| `MONGODB_URI` | Required | Connection URI beginning with `mongodb://` or `mongodb+srv://`. Lingora selects the `Lingora` database even if the URI includes a database path. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` outside production | Comma-separated frontend and admin HTTP(S) origins. Production defaults to an empty allowlist. An explicitly empty value disables cross-origin browser access in any environment. |
| `SWAGGER_ENABLED` | `true` outside production, `false` in production | Accepts `true` or `false`. Enables or disables the Swagger UI and OpenAPI documents together. |

Missing or invalid configuration stops startup. If the MongoDB URI is valid but the server is unreachable when Lingora starts, the API serves liveness and retries the initial connection in the background. Readiness returns `503` until MongoDB responds to a ping.

## API endpoints

| Endpoint | Response |
| --- | --- |
| `GET /api/v1/health` | `200` with `{"status":"ok"}` when the API process is running. |
| `GET /api/v1/health/ready` | `200` with `{"status":"ready"}` when MongoDB responds. Otherwise, `503` with `{"status":"unavailable"}`. |
| `GET /api/docs` | Swagger UI for Lingora Backend API version 1.0, when enabled. |
| `GET /api/docs-json` | OpenAPI JSON document, when enabled. |

## Verification

```bash
npm run build
npm run lint
npm test
npm run test:e2e
npx --yes npm@11 audit
```

The HTTP tests use a mocked MongoDB connection. All Vitest tests run without database credentials. To verify your database connection, start Lingora and call `GET /api/v1/health/ready`.
