import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Configuration } from '../config/environment.js';

export function configureApp(app: INestApplication): number {
  const config = app.get<ConfigService<Configuration>>(ConfigService);
  const { port, corsOrigins, swaggerEnabled } = config.getOrThrow('app', {
    infer: true,
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: corsOrigins });

  if (swaggerEnabled) {
    const options = new DocumentBuilder()
      .setTitle('Lingora Backend')
      .setVersion('1.0')
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, options),
    );
  }

  return port;
}
