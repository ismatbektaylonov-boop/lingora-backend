import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { CorsOptionsDelegate } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Request } from 'express';
import type { Configuration } from '../config/environment.js';
import { REFRESH_COOKIE } from '../modules/auth/auth.constants.js';

export function configureApp(app: INestApplication): number {
  const config = app.get<ConfigService<Configuration>>(ConfigService);
  const { port, corsOrigins, swaggerEnabled } = config.getOrThrow('app', {
    infer: true,
  });

  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  const cors: CorsOptionsDelegate<Request> = (request, callback) => {
    const origin = request.headers.origin;
    const allowed = typeof origin === 'string' && corsOrigins.includes(origin);
    callback(null, { origin: allowed ? origin : [], credentials: allowed });
  };
  app.enableCors(cors);

  if (swaggerEnabled) {
    const options = new DocumentBuilder()
      .setTitle('Lingora Backend')
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth(REFRESH_COOKIE, undefined, REFRESH_COOKIE)
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, options),
    );
  }

  return port;
}
