import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import {
  type AdminPageQueryDto,
  paginate,
} from '../../common/content/content.dto.js';
import { withDuplicateKeyConflict } from '../../database/duplicate-key.js';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { CATEGORY_MODEL, type Category } from './category.schema.js';
import {
  CategoryDto,
  type CreateCategoryDto,
  type UpdateCategoryDto,
} from './dto/category.dto.js';

const categoryOrder = { sortOrder: 1, slug: 1 } as const;

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(CATEGORY_MODEL) private readonly categories: Model<Category>,
  ) {}

  async listPublic(): Promise<CategoryDto[]> {
    const rows = await this.categories
      .find({ isActive: true })
      .sort(categoryOrder)
      .lean()
      .exec();
    return rows.map((row) => CategoryDto.from(row));
  }

  async getPublic(slug: string): Promise<CategoryDto> {
    const row = await this.categories
      .findOne({ slug, isActive: true })
      .lean()
      .exec();
    if (!row) throw new NotFoundException('Category not found.');
    return CategoryDto.from(row);
  }

  async listAdmin({ page, limit }: AdminPageQueryDto) {
    const [rows, total] = await Promise.all([
      this.categories
        .find()
        .sort(categoryOrder)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.categories.countDocuments().exec(),
    ]);
    return paginate(
      rows.map((row) => CategoryDto.from(row)),
      page,
      limit,
      total,
    );
  }

  async getAdmin(id: string): Promise<CategoryDto> {
    const row = await this.categories.findById(id).lean().exec();
    if (!row) throw new NotFoundException('Category not found.');
    return CategoryDto.from(row);
  }

  async create(input: CreateCategoryDto): Promise<CategoryDto> {
    await ensureIndexes(this.categories);
    const row = await withDuplicateKeyConflict(
      () => this.categories.create(input),
      'Category slug already exists.',
    );
    return CategoryDto.from(row);
  }

  async update(id: string, input: UpdateCategoryDto): Promise<CategoryDto> {
    await ensureIndexes(this.categories);
    const row = await withDuplicateKeyConflict(
      () =>
        this.categories
          .findByIdAndUpdate(
            id,
            { $set: input },
            { returnDocument: 'after', runValidators: true },
          )
          .lean()
          .exec(),
      'Category slug already exists.',
    );
    if (!row) throw new NotFoundException('Category not found.');
    return CategoryDto.from(row);
  }

  findBySlug(slug: string) {
    return this.categories.findOne({ slug }).lean().exec();
  }

  exists(id: string, session: ClientSession) {
    return this.categories.exists({ _id: id }).session(session).exec();
  }

  lockReference(id: string, session: ClientSession) {
    return this.categories
      .findByIdAndUpdate(
        id,
        { $inc: { referenceVersion: 1 } },
        { session, timestamps: false, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }
}
