import { ConflictException } from '@nestjs/common';
import { mongo } from 'mongoose';

export function isDuplicateKey(error: unknown): boolean {
  return error instanceof mongo.MongoServerError && error.code === 11000;
}

export async function withDuplicateKeyConflict<T>(
  operation: () => Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isDuplicateKey(error)) throw new ConflictException(message);
    throw error;
  }
}
