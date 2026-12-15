import type { Connection } from 'mongoose';
import { ensureIndexes } from '../database/ensure-indexes.js';
import {
  CATEGORY_MODEL,
  categorySchema,
  type Category,
} from '../modules/categories/category.schema.js';
import {
  LANGUAGE_MODEL,
  languageSchema,
  type Language,
} from '../modules/languages/language.schema.js';

const languages = [
  {
    name: 'English',
    nativeName: 'English',
    code: 'en',
    levels: [
      { code: 'A1', label: 'Beginner', sortOrder: 1 },
      { code: 'A2', label: 'Elementary', sortOrder: 2 },
      { code: 'B1', label: 'Intermediate', sortOrder: 3 },
      { code: 'B2', label: 'Upper Intermediate', sortOrder: 4 },
      { code: 'C1', label: 'Advanced', sortOrder: 5 },
      { code: 'C2', label: 'Proficient', sortOrder: 6 },
    ],
  },
  {
    name: 'Korean',
    nativeName: '한국어',
    code: 'ko',
    levels: Array.from({ length: 6 }, (_, index) => ({
      code: `TOPIK_${index + 1}`,
      label: `TOPIK Level ${index + 1}`,
      sortOrder: index + 1,
    })),
  },
];

const categories = [
  { name: 'Movies', slug: 'movies', sortOrder: 1 },
  { name: 'Cartoons', slug: 'cartoons', sortOrder: 2 },
  { name: 'K-Dramas', slug: 'k-dramas', sortOrder: 3 },
  { name: 'Daily Life', slug: 'daily-life', sortOrder: 4 },
];

export async function seedInitialContent(
  connection: Connection,
): Promise<void> {
  const languageModel = connection.model<Language>(
    LANGUAGE_MODEL,
    languageSchema,
  );
  const categoryModel = connection.model<Category>(
    CATEGORY_MODEL,
    categorySchema,
  );
  await Promise.all([
    ensureIndexes(languageModel),
    ensureIndexes(categoryModel),
  ]);

  const now = new Date();
  await languageModel.bulkWrite(
    languages.map((language) => ({
      updateOne: {
        filter: { code: language.code },
        update: {
          $setOnInsert: {
            ...language,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        upsert: true,
        timestamps: false,
      },
    })),
  );
  await categoryModel.bulkWrite(
    categories.map((category) => ({
      updateOne: {
        filter: { slug: category.slug },
        update: {
          $setOnInsert: {
            ...category,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        upsert: true,
        timestamps: false,
      },
    })),
  );
}
