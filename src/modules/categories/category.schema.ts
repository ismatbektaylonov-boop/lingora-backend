import { Schema, type Types } from 'mongoose';

export const CATEGORY_MODEL = 'Category';
export const CATEGORY_COLLECTION = 'categories';

export interface Category {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  referenceVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export const categorySchema = new Schema<Category>(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, default: null },
    imageUrl: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0, min: 0 },
    referenceVersion: { type: Number, default: 0, select: false },
  },
  {
    collection: CATEGORY_COLLECTION,
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);
categorySchema.index({ isActive: 1, sortOrder: 1, slug: 1 });
