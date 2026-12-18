import type { PipelineStage } from 'mongoose';
import { CATEGORY_COLLECTION } from '../categories/category.schema.js';
import { LANGUAGE_COLLECTION } from '../languages/language.schema.js';
import type { PublicSceneQueryDto } from './dto/scene.dto.js';

const sortOptions = {
  newest: { publishedAt: -1, _id: -1 },
  oldest: { publishedAt: 1, _id: 1 },
  title: { title: 1, _id: 1 },
} satisfies Record<PublicSceneQueryDto['sort'], PipelineStage.Sort['$sort']>;

export function titlePattern(search: string): RegExp {
  return new RegExp(search.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'), 'i');
}

export function activeCatalogReferences(
  filters?: Pick<PublicSceneQueryDto, 'language' | 'category'>,
): (PipelineStage.Lookup | PipelineStage.Unwind)[] {
  return [
    {
      $lookup: {
        from: LANGUAGE_COLLECTION,
        localField: 'languageId',
        foreignField: '_id',
        as: 'language',
        pipeline: [
          {
            $match: {
              isActive: true,
              ...(filters?.language && { code: filters.language }),
            },
          },
          { $project: { _id: 0, code: 1, name: 1 } },
        ],
      },
    },
    { $unwind: '$language' },
    {
      $lookup: {
        from: CATEGORY_COLLECTION,
        localField: 'categoryId',
        foreignField: '_id',
        as: 'category',
        pipeline: [
          {
            $match: {
              isActive: true,
              ...(filters?.category && { slug: filters.category }),
            },
          },
          { $project: { _id: 0, slug: 1, name: 1 } },
        ],
      },
    },
    { $unwind: '$category' },
  ];
}

export function catalogProjection(detail = false): PipelineStage.Project {
  return {
    $project: {
      _id: 0,
      id: { $toString: '$_id' },
      title: 1,
      slug: 1,
      language: 1,
      category: 1,
      level: 1,
      thumbnailUrl: {
        $ifNull: [
          '$thumbnailUrl',
          {
            $concat: [
              'https://i.ytimg.com/vi/',
              '$video.videoId',
              '/hqdefault.jpg',
            ],
          },
        ],
      },
      durationMs: { $subtract: ['$video.endMs', '$video.startMs'] },
      dialogueCount: '$publishedDialogueCount',
      ...(detail && {
        description: 1,
        sourceAttribution: 1,
        video: {
          provider: '$video.provider',
          videoId: '$video.videoId',
          startMs: '$video.startMs',
          endMs: '$video.endMs',
        },
      }),
    },
  };
}

export function catalogSort(
  sort: PublicSceneQueryDto['sort'],
): PipelineStage.Sort {
  return { $sort: sortOptions[sort] };
}
