import type { Model } from 'mongoose';

const pending = new WeakMap<object, Promise<void>>();

export function ensureIndexes<T>(model: Model<T>): Promise<void> {
  const existing = pending.get(model);
  if (existing) return existing;

  // Lazy connections with buffering disabled cannot build indexes at import time.
  const creation = model.createIndexes().catch((error: unknown) => {
    pending.delete(model);
    throw error;
  });
  pending.set(model, creation);
  return creation;
}
