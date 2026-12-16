import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type PipelineStage } from 'mongoose';
import {
  paginate,
  type AdminPageQueryDto,
} from '../../common/content/content.dto.js';
import { activeCatalogReferences } from '../scenes/scene-catalog.js';
import {
  SCENE_COLLECTION,
  SCENE_MODEL,
  SceneStatus,
  type Scene,
} from '../scenes/scene.schema.js';
import {
  LESSON_ATTEMPT_COLLECTION,
  LESSON_ATTEMPT_MODEL,
  type LessonAttempt,
} from './lesson-attempt.schema.js';
import type {
  LessonProgressDto,
  LessonProgressPageDto,
} from './dto/lesson-progress.dto.js';

const statsGroup = {
  attempted: { $addToSet: '$dialogueId' },
  correct: { $addToSet: { $cond: ['$correct', '$dialogueId', null] } },
  attemptCount: { $sum: 1 },
  lastAttemptAt: { $max: '$attemptedAt' },
};

// Both pipelines put the public scene in `scene` and grouped events in `stats`.
const progressProjection: PipelineStage[] = [
  {
    $project: {
      _id: 0,
      scene: {
        id: { $toString: '$scene._id' },
        slug: '$scene.slug',
        title: '$scene.title',
        language: '$scene.language',
        category: '$scene.category',
        level: '$scene.level',
      },
      totalExercises: '$scene.publishedDialogueCount',
      attemptedExercises: { $size: { $ifNull: ['$stats.attempted', []] } },
      correctExercises: {
        $size: {
          $setDifference: [{ $ifNull: ['$stats.correct', []] }, [null]],
        },
      },
      attemptCount: { $ifNull: ['$stats.attemptCount', 0] },
      lastAttemptAt: { $ifNull: ['$stats.lastAttemptAt', null] },
    },
  },
  {
    $set: {
      completed: {
        $and: [
          { $gt: ['$totalExercises', 0] },
          { $eq: ['$totalExercises', '$correctExercises'] },
        ],
      },
    },
  },
];

@Injectable()
export class LessonProgressService {
  constructor(
    @InjectModel(SCENE_MODEL) private readonly scenes: Model<Scene>,
    @InjectModel(LESSON_ATTEMPT_MODEL)
    private readonly attempts: Model<LessonAttempt>,
  ) {}

  async getSceneProgress(
    userId: string,
    slug: string,
  ): Promise<LessonProgressDto> {
    const [result] = await this.scenes
      .aggregate<LessonProgressDto>([
        { $match: { slug, status: SceneStatus.PUBLISHED } },
        ...activeCatalogReferences(),
        {
          $lookup: {
            from: LESSON_ATTEMPT_COLLECTION,
            let: { sceneId: '$_id', revision: '$revision' },
            pipeline: [
              {
                $match: {
                  userId: new Types.ObjectId(userId),
                  $expr: {
                    $and: [
                      { $eq: ['$sceneId', '$$sceneId'] },
                      { $eq: ['$sceneRevision', '$$revision'] },
                    ],
                  },
                },
              },
              { $group: { _id: null, ...statsGroup } },
            ],
            as: 'stats',
          },
        },
        { $set: { scene: '$$ROOT', stats: { $arrayElemAt: ['$stats', 0] } } },
        ...progressProjection,
      ])
      .readConcern('snapshot')
      .exec();
    if (!result) throw new NotFoundException('Scene not found.');
    return result;
  }

  async listProgress(
    userId: string,
    query: AdminPageQueryDto,
  ): Promise<LessonProgressPageDto> {
    const { page, limit } = query;
    const [result] = await this.attempts
      .aggregate<{ items: LessonProgressDto[]; count: { total: number }[] }>([
        { $match: { userId: new Types.ObjectId(userId) } },
        {
          $group: {
            _id: { sceneId: '$sceneId', revision: '$sceneRevision' },
            ...statsGroup,
          },
        },
        {
          $lookup: {
            from: SCENE_COLLECTION,
            let: { sceneId: '$_id.sceneId', revision: '$_id.revision' },
            pipeline: [
              {
                $match: {
                  status: SceneStatus.PUBLISHED,
                  $expr: {
                    $and: [
                      { $eq: ['$_id', '$$sceneId'] },
                      { $eq: ['$revision', '$$revision'] },
                    ],
                  },
                },
              },
              ...activeCatalogReferences(),
            ],
            as: 'scene',
          },
        },
        { $unwind: '$scene' },
        { $set: { stats: '$$ROOT' } },
        ...progressProjection,
        { $sort: { lastAttemptAt: -1, 'scene.id': 1 } },
        {
          $facet: {
            items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
            count: [{ $count: 'total' }],
          },
        },
      ])
      .readConcern('snapshot')
      .exec();
    return paginate(
      result?.items ?? [],
      page,
      limit,
      result?.count[0]?.total ?? 0,
    );
  }
}
