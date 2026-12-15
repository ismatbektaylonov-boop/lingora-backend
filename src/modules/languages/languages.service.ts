import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import {
  type AdminPageQueryDto,
  paginate,
} from '../../common/content/content.dto.js';
import { contentTransaction } from '../../database/content-transaction.js';
import { withDuplicateKeyConflict } from '../../database/duplicate-key.js';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { SCENE_MODEL, type Scene } from '../scenes/scene.schema.js';
import {
  LanguageDto,
  type CreateLanguageDto,
  type UpdateLanguageDto,
} from './dto/language.dto.js';
import { validateLanguageLevels } from './language-levels.js';
import { LANGUAGE_MODEL, type Language } from './language.schema.js';

@Injectable()
export class LanguagesService {
  constructor(
    @InjectModel(LANGUAGE_MODEL) private readonly languages: Model<Language>,
    @InjectModel(SCENE_MODEL) private readonly scenes: Model<Scene>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async listPublic(): Promise<LanguageDto[]> {
    const rows = await this.languages
      .find({ isActive: true })
      .sort({ code: 1 })
      .lean()
      .exec();
    return rows.map((row) => LanguageDto.from(row));
  }

  async getPublic(code: string): Promise<LanguageDto> {
    const row = await this.languages
      .findOne({ code, isActive: true })
      .lean()
      .exec();
    if (!row) throw new NotFoundException('Language not found.');
    return LanguageDto.from(row);
  }

  async listAdmin({ page, limit }: AdminPageQueryDto) {
    const [rows, total] = await Promise.all([
      this.languages
        .find()
        .sort({ code: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.languages.countDocuments().exec(),
    ]);
    return paginate(
      rows.map((row) => LanguageDto.from(row)),
      page,
      limit,
      total,
    );
  }

  async getAdmin(id: string): Promise<LanguageDto> {
    const row = await this.languages.findById(id).lean().exec();
    if (!row) throw new NotFoundException('Language not found.');
    return LanguageDto.from(row);
  }

  async create(input: CreateLanguageDto): Promise<LanguageDto> {
    validateLanguageLevels(input.levels);
    await ensureIndexes(this.languages);
    const row = await withDuplicateKeyConflict(
      () => this.languages.create(input),
      'Language code already exists.',
    );
    return LanguageDto.from(row);
  }

  async update(id: string, input: UpdateLanguageDto): Promise<LanguageDto> {
    const { levels } = input;
    if (!levels) return this.saveUpdate(id, input);

    validateLanguageLevels(levels);
    return contentTransaction(this.connection, async (session) => {
      // Scene writes selecting a language or a new level must acquire this same lock.
      if (!(await this.lockReference(id, session)))
        throw new NotFoundException('Language not found.');
      const referenced = await this.scenes
        .exists({
          languageId: id,
          level: { $nin: levels.map(({ code }) => code) },
        })
        .session(session);
      if (referenced)
        throw new ConflictException(
          'A level in use by a scene cannot be removed.',
        );
      return this.saveUpdate(id, input, session);
    });
  }

  findByCode(code: string) {
    return this.languages.findOne({ code }).lean().exec();
  }

  lockReference(id: string, session: ClientSession) {
    return this.languages
      .findByIdAndUpdate(
        id,
        { $inc: { referenceVersion: 1 } },
        { session, timestamps: false, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  private async saveUpdate(
    id: string,
    input: UpdateLanguageDto,
    session?: ClientSession,
  ): Promise<LanguageDto> {
    const row = await this.languages
      .findByIdAndUpdate(
        id,
        { $set: input },
        { session, returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    if (!row) throw new NotFoundException('Language not found.');
    return LanguageDto.from(row);
  }
}
