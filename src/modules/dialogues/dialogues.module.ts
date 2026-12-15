import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScenesModule } from '../scenes/scenes.module.js';
import { DIALOGUE_MODEL, dialogueSchema } from './dialogue.schema.js';
import { DialoguesAdminController } from './dialogues-admin.controller.js';
import { DialoguesService } from './dialogues.service.js';

@Module({
  imports: [
    ScenesModule,
    MongooseModule.forFeature([
      { name: DIALOGUE_MODEL, schema: dialogueSchema },
    ]),
  ],
  controllers: [DialoguesAdminController],
  providers: [DialoguesService],
})
export class DialoguesModule {}
