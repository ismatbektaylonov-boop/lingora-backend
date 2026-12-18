import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  Types,
  type ClientSession,
  type Connection,
  type Model,
  type QueryFilter,
} from 'mongoose';
import { paginate } from '../../common/content/content.dto.js';
import { contentTransaction } from '../../database/content-transaction.js';
import { withDuplicateKeyConflict } from '../../database/duplicate-key.js';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { CategoriesService } from '../categories/categories.service.js';
import {
  assertChronological,
  validateDialogue,
  validatePublishableDialogues,
} from '../dialogues/dialogue-validation.js';
import { DIALOGUE_MODEL, type Dialogue } from '../dialogues/dialogue.schema.js';
import { LanguagesService } from '../languages/languages.service.js';
import type {
  ImportSceneTranscriptDto,
  SceneTranscriptResultDto,
} from './dto/scene-transcript.dto.js';
import {
  AdminSceneDto,
  type AdminSceneQueryDto,
  CreateSceneDto,
  type PublicSceneDetailDto,
  type PublicSceneDto,
  type PublicSceneQueryDto,
  type UpdateSceneDto,
} from './dto/scene.dto.js';
import {
  activeCatalogReferences,
  catalogProjection,
  catalogSort,
  titlePattern,
} from './scene-catalog.js';
import { SCENE_MODEL, SceneStatus, type Scene } from './scene.schema.js';
import { slugFromTitle, validateVideoSource } from './video-source.js';

function transcriptCueKey(cue: Pick<Dialogue, 'startMs' | 'endMs' | 'text'>) {
  return `${cue.startMs}:${cue.endMs}:${cue.text}`;
}

@Injectable()
export class ScenesService {
  constructor(
    @InjectModel(SCENE_MODEL) private readonly scenes: Model<Scene>,
    @InjectModel(DIALOGUE_MODEL) private readonly dialogues: Model<Dialogue>,
    @Inject(LanguagesService) private readonly languages: LanguagesService,
    @Inject(CategoriesService) private readonly categories: CategoriesService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async listPublic(query: PublicSceneQueryDto) {
    const { page, limit, sort } = query;
    const filter = await this.resolveFilters(query);
    if (!filter) return paginate([], page, limit, 0);
    const [result] = await this.scenes
      .aggregate<{ items: PublicSceneDto[]; count: { total: number }[] }>([
        { $match: { ...filter, status: SceneStatus.PUBLISHED } },
        catalogSort(sort),
        ...activeCatalogReferences(query),
        {
          $facet: {
            items: [
              { $skip: (page - 1) * limit },
              { $limit: limit },
              catalogProjection(),
            ],
            count: [{ $count: 'total' }],
          },
        },
      ])
      .exec();
    return paginate(result.items, page, limit, result.count[0]?.total ?? 0);
  }

  async getPublic(slug: string): Promise<PublicSceneDetailDto> {
    const [row] = await this.scenes
      .aggregate<PublicSceneDetailDto>([
        { $match: { slug, status: SceneStatus.PUBLISHED } },
        ...activeCatalogReferences(),
        catalogProjection(true),
      ])
      .exec();
    if (!row) throw new NotFoundException('Scene not found.');
    return row;
  }

  async listAdmin(query: AdminSceneQueryDto) {
    const { page, limit, status } = query;
    const filters = await this.resolveFilters(query);
    if (!filters) return paginate([], page, limit, 0);
    const filter = { ...filters, ...(status && { status }) };
    const [rows, total] = await Promise.all([
      this.scenes
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.scenes.countDocuments(filter).exec(),
    ]);
    return paginate(
      rows.map((row) => AdminSceneDto.from(row)),
      page,
      limit,
      total,
    );
  }

  async getAdmin(id: string): Promise<AdminSceneDto> {
    const row = await this.scenes.findById(id).lean().exec();
    if (!row) throw new NotFoundException('Scene not found.');
    return AdminSceneDto.from(row);
  }

  async assertExists(id: string): Promise<void> {
    if (!(await this.scenes.exists({ _id: id })))
      throw new NotFoundException('Scene not found.');
  }

  async create(input: CreateSceneDto, adminId: string): Promise<AdminSceneDto> {
    validateVideoSource(input.video);
    await ensureIndexes(this.scenes);
    const id = new Types.ObjectId();
    const slug = input.slug ?? slugFromTitle(input.title, id.toHexString());
    return withDuplicateKeyConflict(
      () =>
        contentTransaction(this.connection, async (session) => {
          await this.validateLevel(input.languageId, input.level, session);
          await this.assertCategory(input.categoryId, session);
          const [scene] = await this.scenes.create(
            [
              {
                _id: id,
                title: input.title,
                slug,
                description: input.description,
                languageId: input.languageId,
                categoryId: input.categoryId,
                level: input.level,
                thumbnailUrl: input.thumbnailUrl,
                video: input.video,
                sourceAttribution: input.sourceAttribution,
                rightsConfirmed: input.rightsConfirmed,
                status: SceneStatus.DRAFT,
                createdBy: adminId,
              },
            ],
            { session },
          );
          return AdminSceneDto.from(scene);
        }),
      'Scene slug already exists.',
    );
  }

  async update(id: string, input: UpdateSceneDto): Promise<AdminSceneDto> {
    if (input.slug !== undefined) await ensureIndexes(this.scenes);
    return withDuplicateKeyConflict(
      () =>
        this.withDraft(id, async (scene, session) => {
          if (
            scene.publishedAt &&
            input.slug !== undefined &&
            input.slug !== scene.slug
          ) {
            throw new ConflictException(
              'The slug cannot change after the first publication.',
            );
          }

          const currentLanguage = scene.languageId.toHexString();
          const language = input.languageId?.toLowerCase() ?? currentLanguage;
          const level = input.level ?? scene.level;
          if (
            language !== currentLanguage &&
            (await this.dialogues
              .exists({ sceneId: scene._id })
              .session(session))
          ) {
            throw new ConflictException(
              'Remove the existing dialogues before changing the learning language.',
            );
          }
          if (language !== currentLanguage || level !== scene.level)
            await this.validateLevel(language, level, session);
          if (input.categoryId !== undefined)
            await this.assertCategory(input.categoryId, session);
          if (input.video) {
            validateVideoSource(input.video);
            const outside = await this.dialogues
              .exists({
                sceneId: scene._id,
                $or: [
                  { startMs: { $lt: input.video.startMs } },
                  { endMs: { $gt: input.video.endMs } },
                ],
              })
              .session(session);
            if (outside)
              throw new ConflictException(
                'The new video bounds would exclude existing dialogues.',
              );
          }

          const updated = await this.scenes
            .findByIdAndUpdate(
              id,
              { $set: input },
              {
                session,
                returnDocument: 'after',
                runValidators: true,
              },
            )
            .lean()
            .orFail()
            .exec();
          return AdminSceneDto.from(updated);
        }),
      'Scene slug already exists.',
    );
  }

  publish(id: string): Promise<AdminSceneDto> {
    return this.withDraft(id, async (scene, session) => {
      if (!scene.rightsConfirmed)
        throw new ConflictException('Confirm usage rights before publication.');
      const metadata = plainToInstance(CreateSceneDto, {
        title: scene.title,
        slug: scene.slug,
        description: scene.description,
        level: scene.level,
        thumbnailUrl: scene.thumbnailUrl,
        video: scene.video,
        sourceAttribution: scene.sourceAttribution,
        rightsConfirmed: scene.rightsConfirmed,
        languageId:
          scene.languageId instanceof Types.ObjectId
            ? scene.languageId.toHexString()
            : undefined,
        categoryId:
          scene.categoryId instanceof Types.ObjectId
            ? scene.categoryId.toHexString()
            : undefined,
      });
      if (!metadata.slug || validateSync(metadata).length) {
        throw new ConflictException(
          'Scene metadata is invalid for publication.',
        );
      }
      validateVideoSource(scene.video);
      const language = await this.languages.lockReference(
        scene.languageId.toHexString(),
        session,
      );
      const category = await this.categories.lockReference(
        scene.categoryId.toHexString(),
        session,
      );
      if (!language?.isActive || !category?.isActive) {
        throw new ConflictException(
          'Publication requires an active language and category.',
        );
      }
      if (!language.levels.some(({ code }) => code === scene.level)) {
        throw new ConflictException(
          'The selected level is no longer available in the language.',
        );
      }
      const dialogues = await this.dialogues
        .find({ sceneId: scene._id })
        .sort({ order: 1 })
        .session(session)
        .lean()
        .exec();
      validatePublishableDialogues(dialogues, scene.video);

      const updated = await this.scenes
        .findByIdAndUpdate(
          id,
          {
            $set: {
              status: SceneStatus.PUBLISHED,
              publishedAt: new Date(),
              publishedDialogueCount: dialogues.length,
            },
          },
          { session, returnDocument: 'after' },
        )
        .lean()
        .orFail()
        .exec();
      return AdminSceneDto.from(updated);
    });
  }

  unpublish(id: string): Promise<AdminSceneDto> {
    return this.transition(id, [SceneStatus.PUBLISHED], SceneStatus.DRAFT);
  }

  archive(id: string): Promise<AdminSceneDto> {
    return this.transition(
      id,
      [SceneStatus.DRAFT, SceneStatus.PUBLISHED],
      SceneStatus.ARCHIVED,
    );
  }

  restore(id: string): Promise<AdminSceneDto> {
    return this.transition(id, [SceneStatus.ARCHIVED], SceneStatus.DRAFT);
  }

  async importTranscript(
    id: string,
    { videoId, description, cues }: ImportSceneTranscriptDto,
  ): Promise<SceneTranscriptResultDto> {
    await ensureIndexes(this.dialogues);
    return contentTransaction(this.connection, async (session) => {
      const scene = await this.scenes
        .findById(id)
        .session(session)
        .lean()
        .exec();
      if (!scene) throw new NotFoundException('Scene not found.');
      if (scene.status === SceneStatus.ARCHIVED || !scene.rightsConfirmed) {
        throw new ConflictException(
          'Transcript import requires an active scene with confirmed rights.',
        );
      }
      if (videoId !== scene.video.videoId) {
        throw new ConflictException(
          'The transcript belongs to a different video.',
        );
      }
      const current = await this.dialogues
        .find({ sceneId: scene._id })
        .session(session)
        .lean()
        .exec();
      const ordered = [...cues].sort(
        (left, right) => left.startMs - right.startMs,
      );
      const video = {
        ...scene.video,
        startMs: Math.min(scene.video.startMs, ordered[0].startMs),
        endMs: Math.max(scene.video.endMs, ordered[ordered.length - 1].endMs),
      };
      validateVideoSource(video);
      const rows = ordered.map((cue, index) => ({
        startMs: cue.startMs,
        endMs: cue.endMs,
        text: cue.text,
        speaker: cue.speaker,
        hint: cue.hint,
        sceneId: scene._id,
        order: index + 1,
        translations: cue.translations ?? [],
      }));
      for (const row of rows) validateDialogue(row, video);
      assertChronological(rows);
      const targetKeys = new Set(rows.map(transcriptCueKey));
      if (current.some((cue) => !targetKeys.has(transcriptCueKey(cue)))) {
        throw new ConflictException(
          'Include all existing dialogues with their original text and timestamps.',
        );
      }

      const existing = new Map(
        current.map((row) => [transcriptCueKey(row), row]),
      );
      const additions = rows.filter(
        (row) => !existing.has(transcriptCueKey(row)),
      );
      const moves = rows.flatMap(({ order, ...cue }) => {
        const row = existing.get(transcriptCueKey(cue));
        return row && row.order !== order ? [{ id: row._id, order }] : [];
      });
      if (
        !additions.length &&
        !moves.length &&
        (description === undefined || description === scene.description)
      ) {
        return {
          dialogueCount: rows.length,
          added: 0,
          scene: AdminSceneDto.from(scene),
        };
      }

      // Lock the same scene document as manual edits and lifecycle transitions.
      // Existing exercise IDs and the progress revision survive additive imports.
      const updated = await this.scenes
        .findByIdAndUpdate(
          scene._id,
          {
            $set: {
              video,
              ...(description !== undefined && { description }),
              ...(scene.status === SceneStatus.PUBLISHED && {
                publishedDialogueCount: rows.length,
              }),
            },
            ...(scene.status === SceneStatus.DRAFT && {
              $inc: { revision: 1 },
            }),
          },
          { session, returnDocument: 'after' },
        )
        .lean()
        .orFail()
        .exec();
      if (moves.length) {
        await this.dialogues.bulkWrite(
          moves.map(({ id, order }) => ({
            updateOne: {
              filter: { _id: id },
              update: { $set: { order: -order } },
              timestamps: false,
            },
          })),
          { session },
        );
        await this.dialogues.bulkWrite(
          moves.map(({ id, order }) => ({
            updateOne: { filter: { _id: id }, update: { $set: { order } } },
          })),
          { session },
        );
      }
      if (additions.length)
        await this.dialogues.insertMany(additions, { session });
      return {
        dialogueCount: rows.length,
        added: additions.length,
        scene: AdminSceneDto.from(updated),
      };
    });
  }

  withDraft<T>(
    id: string,
    work: (scene: Scene, session: ClientSession) => Promise<T>,
  ): Promise<T> {
    return contentTransaction(this.connection, async (session) => {
      // Write-lock the parent before reading dialogues. A conflicting write retries the transaction.
      const scene = await this.scenes
        .findOneAndUpdate(
          { _id: id, status: SceneStatus.DRAFT },
          { $inc: { revision: 1 } },
          { session, timestamps: false, returnDocument: 'after' },
        )
        .lean()
        .exec();
      if (!scene) {
        if (!(await this.scenes.exists({ _id: id }).session(session)))
          throw new NotFoundException('Scene not found.');
        throw new ConflictException('This operation requires a draft scene.');
      }
      return work(scene, session);
    });
  }

  private async transition(
    id: string,
    from: SceneStatus[],
    status: SceneStatus,
  ): Promise<AdminSceneDto> {
    // A single atomic write still conflicts with transactions locking this same scene.
    const row = await this.scenes
      .findOneAndUpdate(
        { _id: id, status: { $in: from } },
        { $set: { status }, $inc: { revision: 1 } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (row) return AdminSceneDto.from(row);
    await this.assertExists(id);
    throw new ConflictException(
      'The scene cannot make this lifecycle transition.',
    );
  }

  private async validateLevel(
    languageId: string,
    level: string,
    session: ClientSession,
  ): Promise<void> {
    const language = await this.languages.lockReference(languageId, session);
    if (!language) throw new NotFoundException('Language not found.');
    if (!language.levels.some(({ code }) => code === level)) {
      throw new BadRequestException(
        'Level does not belong to the selected language.',
      );
    }
  }

  private async assertCategory(
    categoryId: string,
    session: ClientSession,
  ): Promise<void> {
    if (!(await this.categories.exists(categoryId, session)))
      throw new NotFoundException('Category not found.');
  }

  private async resolveFilters(
    query: PublicSceneQueryDto | AdminSceneQueryDto,
  ): Promise<QueryFilter<Scene> | null> {
    const [language, category] = await Promise.all([
      query.language ? this.languages.findByCode(query.language) : undefined,
      query.category ? this.categories.findBySlug(query.category) : undefined,
    ]);
    if ((query.language && !language) || (query.category && !category))
      return null;
    return {
      ...(language && { languageId: language._id }),
      ...(category && { categoryId: category._id }),
      ...(query.level && { level: query.level }),
      ...(query.search && { title: titlePattern(query.search) }),
    };
  }
}
