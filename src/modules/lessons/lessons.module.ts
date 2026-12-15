import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  DIALOGUE_MODEL,
  dialogueSchema,
} from '../dialogues/dialogue.schema.js';
import { SCENE_MODEL, sceneSchema } from '../scenes/scene.schema.js';
import { AnswerEvaluationService } from './answer-evaluation.service.js';
import { LessonsController } from './lessons.controller.js';
import { LessonsService } from './lessons.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SCENE_MODEL, schema: sceneSchema },
      { name: DIALOGUE_MODEL, schema: dialogueSchema },
    ]),
  ],
  controllers: [LessonsController],
  providers: [LessonsService, AnswerEvaluationService],
})
export class LessonsModule {}
