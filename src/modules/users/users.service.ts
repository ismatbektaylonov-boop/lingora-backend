import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { mongo, type Model } from 'mongoose';
import { ensureIndexes } from '../../database/ensure-indexes.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UserProfileDto } from './dto/user-profile.dto.js';
import { hashPassword, PasswordService } from './password.service.js';
import { USER_MODEL, UserRole, UserStatus, type User } from './user.schema.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isDuplicateKey(error: unknown): boolean {
  return error instanceof mongo.MongoServerError && error.code === 11000;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(USER_MODEL) private readonly users: Model<User>,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
  }) {
    await ensureIndexes(this.users);

    try {
      return await this.users.create({
        name: input.name,
        email: normalizeEmail(input.email),
        passwordHash: input.passwordHash,
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
      });
    } catch (error) {
      if (isDuplicateKey(error))
        throw new ConflictException('Email is already registered.');
      throw error;
    }
  }

  findById(id: string, includePassword = false) {
    const query = this.users.findById(id);
    if (includePassword) query.select('+passwordHash');
    return query.lean().exec();
  }

  findByEmail(email: string, includePassword = false) {
    const query = this.users.findOne({ email: normalizeEmail(email) });
    if (includePassword) query.select('+passwordHash');
    return query.lean().exec();
  }

  async updateProfile(id: string, name: string): Promise<UserProfileDto> {
    const user = await this.users
      .findOneAndUpdate(
        { _id: id, status: UserStatus.ACTIVE },
        { $set: { name } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    if (!user) throw new UnauthorizedException();
    return UserProfileDto.from(user);
  }

  async updatePassword(
    id: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.findById(id, true);
    const matches = await this.passwords.verify(
      currentPassword,
      user?.passwordHash,
    );
    if (!user || user.status !== UserStatus.ACTIVE || !matches) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const passwordHash = await hashPassword(newPassword);
    const updatedUser = await this.users
      .findOneAndUpdate(
        {
          _id: id,
          status: UserStatus.ACTIVE,
          sessionVersion: user.sessionVersion,
        },
        { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!updatedUser) throw new UnauthorizedException();
    await this.sessions.revokePreviousVersions(
      updatedUser._id,
      updatedUser.sessionVersion,
    );
  }

  async updateStatus(id: string, status: UserStatus): Promise<UserProfileDto> {
    const changed =
      status === UserStatus.BLOCKED
        ? { $set: { status }, $inc: { sessionVersion: 1 } }
        : { $set: { status } };

    const user = await this.users
      .findOneAndUpdate({ _id: id, role: UserRole.USER }, changed, {
        returnDocument: 'after',
        runValidators: true,
      })
      .lean()
      .exec();

    if (!user) throw new NotFoundException('Regular user not found.');
    if (status === UserStatus.BLOCKED) {
      await this.sessions.revokePreviousVersions(user._id, user.sessionVersion);
    }
    return UserProfileDto.from(user);
  }

  updateLastLogin(id: string, sessionVersion: number) {
    return this.users
      .findOneAndUpdate(
        { _id: id, status: UserStatus.ACTIVE, sessionVersion },
        { $set: { lastLoginAt: new Date() } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async revokeAllSessions(id: string): Promise<void> {
    const user = await this.users
      .findOneAndUpdate(
        { _id: id, status: UserStatus.ACTIVE },
        { $inc: { sessionVersion: 1 } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!user) throw new UnauthorizedException();
    await this.sessions.revokePreviousVersions(user._id, user.sessionVersion);
  }

  async findAll(page: number, limit: number) {
    const [users, total] = await Promise.all([
      this.users
        .find()
        .select(
          'name email avatar role status emailVerifiedAt lastLoginAt createdAt updatedAt',
        )
        .sort({ _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.users.countDocuments().exec(),
    ]);
    return {
      items: users.map((user) => UserProfileDto.from(user)),
      total,
      page,
      limit,
    };
  }
}
