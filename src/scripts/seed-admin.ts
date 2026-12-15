import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { createConnection } from 'mongoose';
import { validateDatabaseEnvironment } from '../config/environment.js';
import { RegisterDto } from '../modules/auth/dto/credentials.dto.js';
import { hashPassword } from '../modules/users/password.service.js';
import {
  USER_MODEL,
  UserRole,
  UserStatus,
  userSchema,
} from '../modules/users/user.schema.js';
import { isDuplicateKey } from '../modules/users/users.service.js';

async function seedAdmin(): Promise<void> {
  if (existsSync('.env')) loadEnvFile('.env');
  const credentials = plainToInstance(RegisterDto, {
    email: process.env.ADMIN_EMAIL,
    name: process.env.ADMIN_NAME,
    password: process.env.ADMIN_PASSWORD,
  });
  if (validateSync(credentials).length) {
    console.error('Supply a valid ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD.');
    process.exitCode = 1;
    return;
  }

  const { uri, options } = validateDatabaseEnvironment(process.env);
  const connection = createConnection(uri, options);
  try {
    await connection.asPromise();
    const users = connection.model(USER_MODEL, userSchema);
    await users.createIndexes();
    const filter = { email: credentials.email };
    if (!(await users.exists(filter))) {
      try {
        await users.create({
          email: credentials.email,
          name: credentials.name,
          passwordHash: await hashPassword(credentials.password),
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
        });
        console.log('Admin account created.');
        return;
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    }

    const existing = await users.findOne(filter).select('role').lean().exec();
    if (existing?.role === UserRole.ADMIN) {
      console.log('An admin account already uses the supplied email.');
      return;
    }
    console.error(
      'The supplied email is already in use. No account was changed.',
    );
    process.exitCode = 1;
  } finally {
    await connection.close();
  }
}

try {
  await seedAdmin();
} catch {
  console.error(
    'Admin seed failed. Check MongoDB configuration and connectivity.',
  );
  process.exitCode = 1;
}
