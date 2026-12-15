import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './common/configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = configureApp(app);
  app.enableShutdownHooks();
  await app.listen(port);
}
await bootstrap();
