import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  Types,
  type ClientSession,
  type Connection,
  type Model,
} from 'mongoose';
import { contentTransaction } from '../../database/content-transaction.js';
import { DIALOGUE_MODEL, type Dialogue } from '../dialogues/dialogue.schema.js';
import type { PublicSceneDetailDto } from '../scenes/dto/scene.dto.js';
import {
  activeCatalogReferences,
  catalogProjection,
} from '../scenes/scene-catalog.js';
import {
  SCENE_MODEL,
  SceneStatus,
  type Scene,
} from '../scenes/scene.schema.js';
import { answerPattern } from './answer-text.js';
import type { LessonDto } from './dto/lesson.dto.js';

type PublishedScene = PublicSceneDetailDto & { revision: number };

function lessonVersion(
  id: string,
  revision: number,
  dialogueCount: number,
): string {
  return createHash('sha256')
    .update(`${id}:${revision}:${dialogueCount}`)
    .digest('hex');
}

@Injectable()
export class LessonsService {
  constructor(
    @InjectModel(SCENE_MODEL) private readonly scenes: Model<Scene>,
    @InjectModel(DIALOGUE_MODEL) private readonly dialogues: Model<Dialogue>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  getLesson(slug: string): Promise<LessonDto> {
    return contentTransaction(this.connection, async (session) => {
      const { revision, ...scene } = await this.publishedScene(slug, session);
      const rows = await this.dialogues
        .find({ sceneId: new Types.ObjectId(scene.id) })
        .select({
          _id: 1,
          order: 1,
          startMs: 1,
          endMs: 1,
          speaker: 1,
          text: 1,
          hint: 1,
          translations: 1,
        })
        .sort({ order: 1 })
        .session(session)
        .lean()
        .exec();
      const target = scene.language.code.toLowerCase().split('-')[0];
      return {
        scene,
        lessonVersion: lessonVersion(scene.id, revision, scene.dialogueCount),
        exercises: rows.map((row) => ({
          dialogueId: row._id.toHexString(),
          order: row.order,
          startMs: row.startMs,
          endMs: row.endMs,
          speaker: row.speaker,
          hint: row.hint,
          answerPattern: answerPattern(row.text),
          translations: row.translations
            .filter(
              ({ languageCode }) =>
                languageCode.toLowerCase().split('-')[0] !== target,
            )
            .map(({ languageCode, text }) => ({ languageCode, text })),
        })),
      };
    });
  }

  getAnswerKey(
    slug: string,
    dialogueId: string,
  ): Promise<{
    lessonVersion: string;
    text: string;
    sceneId: string;
    sceneRevision: number;
  }> {
    return contentTransaction(this.connection, async (session) => {
      const scene = await this.publishedScene(slug, session);
      if (!Types.ObjectId.isValid(dialogueId))
        throw new NotFoundException('Dialogue not found.');
      const dialogue = await this.dialogues
        .findOne({
          _id: new Types.ObjectId(dialogueId),
          sceneId: new Types.ObjectId(scene.id),
        })
        .select({ _id: 0, text: 1 })
        .session(session)
        .lean()
        .exec();
      if (!dialogue) throw new NotFoundException('Dialogue not found.');
      return {
        lessonVersion: lessonVersion(
          scene.id,
          scene.revision,
          scene.dialogueCount,
        ),
        text: dialogue.text,
        sceneId: scene.id,
        sceneRevision: scene.revision,
      };
    });
  }

  private async publishedScene(
    slug: string,
    session: ClientSession,
  ): Promise<PublishedScene> {
    const projection = catalogProjection(true);
    const [scene] = await this.scenes
      .aggregate<PublishedScene>([
        { $match: { slug, status: SceneStatus.PUBLISHED } },
        ...activeCatalogReferences(),
        { $project: { ...projection.$project, revision: 1 } },
      ])
      .session(session)
      .exec();
    if (!scene) throw new NotFoundException('Scene not found.');
    return scene;
  }
}
