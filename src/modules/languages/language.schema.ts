import { Schema, type Types } from 'mongoose';

export const LANGUAGE_MODEL = 'Language';
export const LANGUAGE_COLLECTION = 'languages';

export interface LanguageLevel {
  code: string;
  label: string;
  sortOrder: number;
}

export interface Language {
  _id: Types.ObjectId;
  name: string;
  nativeName: string;
  code: string;
  levels: LanguageLevel[];
  isActive: boolean;
  referenceVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const levelSchema = new Schema<LanguageLevel>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    label: { type: String, required: true, trim: true },
    sortOrder: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

export const languageSchema = new Schema<Language>(
  {
    name: { type: String, required: true, trim: true },
    nativeName: { type: String, required: true, trim: true },
    code: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      lowercase: true,
      trim: true,
    },
    levels: { type: [levelSchema], required: true, default: undefined },
    isActive: { type: Boolean, default: true },
    referenceVersion: { type: Number, default: 0, select: false },
  },
  {
    collection: LANGUAGE_COLLECTION,
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);
