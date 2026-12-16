import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  DIALOGUE_MODEL,
  dialogueSchema,
} from '../dialogues/dialogue.schema.js';
import { SCENE_MODEL, sceneSchema } from '../scenes/scene.schema.js';
import { AnswerEvaluationService } from './answer-evaluation.service.js';
import {
  LESSON_ATTEMPT_MODEL,
  lessonAttemptSchema,
} from './lesson-attempt.schema.js';
import { LessonAttemptsService } from './lesson-attempts.service.js';
import { LessonProgressController } from './lesson-progress.controller.js';
import { LessonProgressService } from './lesson-progress.service.js';
import { LessonsController } from './lessons.controller.js';
import { LessonsService } from './lessons.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SCENE_MODEL, schema: sceneSchema },
      { name: DIALOGUE_MODEL, schema: dialogueSchema },
      { name: LESSON_ATTEMPT_MODEL, schema: lessonAttemptSchema },
    ]),
  ],
  controllers: [LessonsController, LessonProgressController],
  providers: [
    LessonsService,
    AnswerEvaluationService,
    LessonAttemptsService,
    LessonProgressService,
  ],
})
export class LessonsModule {}
