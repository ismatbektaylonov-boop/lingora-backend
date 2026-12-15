import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import {
  type AdminPageQueryDto,
  paginate,
} from '../../common/content/content.dto.js';
import { withDuplicateKeyConflict } from '../../database/duplicate-key.js';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { ScenesService } from '../scenes/scenes.service.js';
import {
  assertChronological,
  validateDialogue,
} from './dialogue-validation.js';
import { DIALOGUE_MODEL, type Dialogue } from './dialogue.schema.js';
import {
  DialogueDto,
  type CreateDialogueDto,
  type UpdateDialogueDto,
} from './dto/dialogue.dto.js';

@Injectable()
export class DialoguesService {
  constructor(
    @InjectModel(DIALOGUE_MODEL) private readonly dialogues: Model<Dialogue>,
    @Inject(ScenesService) private readonly scenes: ScenesService,
  ) {}

  async list(sceneId: string, { page, limit }: AdminPageQueryDto) {
    await this.scenes.assertExists(sceneId);
    const filter = { sceneId };
    const [rows, total] = await Promise.all([
      this.dialogues
        .find(filter)
        .sort({ order: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.dialogues.countDocuments(filter).exec(),
    ]);
    return paginate(
      rows.map((row) => DialogueDto.from(row)),
      page,
      limit,
      total,
    );
  }

  async get(id: string): Promise<DialogueDto> {
    return DialogueDto.from(await this.find(id));
  }

  async create(
    sceneId: string,
    input: CreateDialogueDto,
  ): Promise<DialogueDto> {
    await ensureIndexes(this.dialogues);
    const {
      order,
      speaker,
      startMs,
      endMs,
      text,
      translations = [],
      hint,
    } = input;
    const data = {
      sceneId,
      order,
      speaker,
      startMs,
      endMs,
      text,
      translations,
      hint,
    };
    return withDuplicateKeyConflict(
      () =>
        this.scenes.withDraft(sceneId, async (scene, session) => {
          validateDialogue(data, scene.video);
          await this.assertNoOverlap(sceneId, startMs, endMs, session);
          const [dialogue] = await this.dialogues.create([data], { session });
          return DialogueDto.from(dialogue);
        }),
      'Dialogue order already exists in this scene.',
    );
  }

  async update(id: string, input: UpdateDialogueDto): Promise<DialogueDto> {
    const parent = (await this.find(id)).sceneId.toHexString();
    return withDuplicateKeyConflict(
      () =>
        this.scenes.withDraft(parent, async (scene, session) => {
          const previous = await this.find(id, session);
          const changes = {
            order: input.order ?? previous.order,
            startMs: input.startMs ?? previous.startMs,
            endMs: input.endMs ?? previous.endMs,
            text: input.text ?? previous.text,
            translations: input.translations ?? previous.translations,
          };
          validateDialogue(changes, scene.video);
          await this.assertNoOverlap(
            parent,
            changes.startMs,
            changes.endMs,
            session,
            id,
          );

          const row = await this.dialogues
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
          return DialogueDto.from(row);
        }),
      'Dialogue order already exists in this scene.',
    );
  }

  async delete(id: string): Promise<void> {
    const parent = (await this.find(id)).sceneId.toHexString();
    await this.scenes.withDraft(parent, async (_scene, session) => {
      const result = await this.dialogues
        .deleteOne({ _id: id }, { session })
        .exec();
      if (!result.deletedCount)
        throw new NotFoundException('Dialogue not found.');
    });
  }

  reorder(sceneId: string, dialogueIds: string[]): Promise<DialogueDto[]> {
    return withDuplicateKeyConflict(
      () =>
        this.scenes.withDraft(sceneId, async (_scene, session) => {
          const current = await this.dialogues
            .find({ sceneId })
            .session(session)
            .lean()
            .exec();
          const byId = new Map(
            current.map((row) => [row._id.toHexString(), row]),
          );
          const ids = dialogueIds.map((id) => id.toLowerCase());
          if (
            ids.length !== current.length ||
            new Set(ids).size !== ids.length
          ) {
            throw new BadRequestException(
              'Supply every dialogue ID for this scene exactly once.',
            );
          }
          const ordered = ids.map((id) => {
            const row = byId.get(id);
            if (!row)
              throw new BadRequestException(
                'Supply every dialogue ID for this scene exactly once.',
              );
            return row;
          });
          assertChronological(ordered);
          if (!ordered.length) return [];

          // Both passes share a transaction. Negative orders clear the unique positive slots.
          await this.dialogues.bulkWrite(
            ordered.map(({ _id }, index) => ({
              updateOne: {
                filter: { _id },
                update: { $set: { order: -index - 1 } },
                timestamps: false,
              },
            })),
            { session },
          );
          await this.dialogues.bulkWrite(
            ordered.map(({ _id }, index) => ({
              updateOne: {
                filter: { _id },
                update: { $set: { order: index + 1 } },
              },
            })),
            { session },
          );
          const rows = await this.dialogues
            .find({ sceneId })
            .sort({ order: 1 })
            .session(session)
            .lean()
            .exec();
          return rows.map((row) => DialogueDto.from(row));
        }),
      'Dialogue order conflicts with another write.',
    );
  }

  private async find(id: string, session?: ClientSession) {
    const row = await this.dialogues
      .findById(id)
      .session(session ?? null)
      .lean()
      .exec();
    if (!row) throw new NotFoundException('Dialogue not found.');
    return row;
  }

  private async assertNoOverlap(
    sceneId: string,
    startMs: number,
    endMs: number,
    session: ClientSession,
    excludeId?: string,
  ): Promise<void> {
    const overlaps = await this.dialogues
      .exists({
        sceneId,
        startMs: { $lt: endMs },
        endMs: { $gt: startMs },
        ...(excludeId && { _id: { $ne: excludeId } }),
      })
      .session(session);
    if (overlaps)
      throw new ConflictException(
        'Dialogue timestamps overlap another dialogue in the scene.',
      );
  }
}
