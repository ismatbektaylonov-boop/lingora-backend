import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SCENE_MODEL, sceneSchema } from '../scenes/scene.schema.js';
import { LANGUAGE_MODEL, languageSchema } from './language.schema.js';
import { LanguagesAdminController } from './languages-admin.controller.js';
import { LanguagesController } from './languages.controller.js';
import { LanguagesService } from './languages.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LANGUAGE_MODEL, schema: languageSchema },
      { name: SCENE_MODEL, schema: sceneSchema },
    ]),
  ],
  controllers: [LanguagesController, LanguagesAdminController],
  providers: [LanguagesService],
  exports: [LanguagesService],
})
export class LanguagesModule {}
