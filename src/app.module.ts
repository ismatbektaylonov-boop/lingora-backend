import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { validateEnvironment } from './config/environment.js';
import { DatabaseExceptionFilter } from './database/database-exception.filter.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { DialoguesModule } from './modules/dialogues/dialogues.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LanguagesModule } from './modules/languages/languages.module.js';
import { LessonsModule } from './modules/lessons/lessons.module.js';
import { ScenesModule } from './modules/scenes/scenes.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      skipProcessEnv: true,
      validate: validateEnvironment,
    }),
    HealthModule,
    AuthModule,
    AdminModule,
    LanguagesModule,
    CategoriesModule,
    ScenesModule,
    DialoguesModule,
    LessonsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: DatabaseExceptionFilter }],
})
export class AppModule {}
