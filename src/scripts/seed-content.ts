import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { createConnection } from 'mongoose';
import { validateDatabaseEnvironment } from '../config/environment.js';
import { seedInitialContent } from './initial-content.js';

async function seedContent(): Promise<void> {
  if (existsSync('.env')) loadEnvFile('.env');
  const { uri, options } = validateDatabaseEnvironment(process.env);
  const connection = createConnection(uri, options);
  try {
    await connection.asPromise();
    await seedInitialContent(connection);
    console.log('Initial language and category metadata is ready.');
  } finally {
    await connection.close();
  }
}

try {
  await seedContent();
} catch {
  console.error(
    'Content seed failed. Check MongoDB configuration and connectivity.',
  );
  process.exitCode = 1;
}
