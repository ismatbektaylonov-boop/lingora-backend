import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesModule } from '../categories/categories.module.js';
import {
  DIALOGUE_MODEL,
  dialogueSchema,
} from '../dialogues/dialogue.schema.js';
import { LanguagesModule } from '../languages/languages.module.js';
import { SCENE_MODEL, sceneSchema } from './scene.schema.js';
import { ScenesAdminController } from './scenes-admin.controller.js';
import { ScenesController } from './scenes.controller.js';
import { ScenesService } from './scenes.service.js';

@Module({
  imports: [
    CategoriesModule,
    LanguagesModule,
    MongooseModule.forFeature([
      { name: SCENE_MODEL, schema: sceneSchema },
      { name: DIALOGUE_MODEL, schema: dialogueSchema },
    ]),
  ],
  controllers: [ScenesController, ScenesAdminController],
  providers: [ScenesService],
  exports: [ScenesService],
})
export class ScenesModule {}
