import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { mongo, Types, type Model } from 'mongoose';
import request, { type Response, type Test as HttpTest } from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/common/configure-app.js';
import { CSRF_HEADER } from '../src/modules/auth/auth.constants.js';
import {
  CATEGORY_MODEL,
  type Category,
} from '../src/modules/categories/category.schema.js';
import {
  DIALOGUE_MODEL,
  type Dialogue,
} from '../src/modules/dialogues/dialogue.schema.js';
import {
  LANGUAGE_MODEL,
  type Language,
} from '../src/modules/languages/language.schema.js';
import { SCENE_MODEL, type Scene } from '../src/modules/scenes/scene.schema.js';
import {
  LESSON_ATTEMPT_MODEL,
  type LessonAttempt,
} from '../src/modules/lessons/lesson-attempt.schema.js';
import {
  SESSION_MODEL,
  type Session,
} from '../src/modules/sessions/session.schema.js';
import { hashPassword } from '../src/modules/users/password.service.js';
import {
  USER_MODEL,
  UserRole,
  UserStatus,
  type User,
} from '../src/modules/users/user.schema.js';
import { seedInitialContent } from '../src/scripts/initial-content.js';

const prefix = '/api/v1';
const origin = 'http://localhost:4000';
const password = 'test account passphrase only';
const a1 = { code: 'A1', label: 'Beginner', sortOrder: 1 };
const a2 = { code: 'A2', label: 'Elementary', sortOrder: 2 };
const languageInput = {
  code: 'en',
  name: 'English',
  nativeName: 'English',
  levels: [a1, a2],
};
const categoryInput = { name: 'Everyday Fiction', slug: 'daily-life' };
const video = {
  provider: 'YOUTUBE',
  videoId: 'Fictional01',
  startMs: 120000,
  endMs: 160000,
};
const firstLine = {
  order: 1,
  startMs: 122000,
  endMs: 124000,
  text: '  여기서 뭐 하고 있어?  ',
};
const nextLine = {
  order: 2,
  startMs: 124000,
  endMs: 126000,
  text: 'Just waiting for a friend.',
};

function id(response: Response): string {
  const body = response.body as { id?: unknown };
  if (typeof body.id !== 'string') throw new Error('Expected a content ID.');
  return body.id;
}

describe('Content management (e2e)', () => {
  let replSet: MongoMemoryReplSet | undefined;
  let app: INestApplication<App> | undefined;
  let languages: Model<Language>;
  let categories: Model<Category>;
  let scenes: Model<Scene>;
  let dialogues: Model<Dialogue>;
  let attempts: Model<LessonAttempt>;
  let users: Model<User>;
  let sessions: Model<Session>;
  let adminToken: string;
  let learnerToken: string;
  let adminId: string;
  let passwordHash: string;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1, dbName: 'Lingora', storageEngine: 'wiredTiger' },
    });
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('PORT', '4000');
    vi.stubEnv('MONGODB_URI', replSet.getUri('Lingora'));
    vi.stubEnv('CORS_ALLOWED_ORIGINS', origin);
    vi.stubEnv('SWAGGER_ENABLED', 'true');
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('JWT_ACCESS_TTL_SECONDS', '900');
    vi.stubEnv('JWT_ISSUER', 'lingora-backend');
    vi.stubEnv('JWT_AUDIENCE', 'lingora-client');
    vi.stubEnv('REFRESH_TOKEN_TTL_DAYS', '7');

    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    users = app.get(getModelToken(USER_MODEL));
    sessions = app.get(getModelToken(SESSION_MODEL));
    languages = app.get(getModelToken(LANGUAGE_MODEL));
    categories = app.get(getModelToken(CATEGORY_MODEL));
    scenes = app.get(getModelToken(SCENE_MODEL));
    dialogues = app.get(getModelToken(DIALOGUE_MODEL));
    attempts = app.get(getModelToken(LESSON_ATTEMPT_MODEL));
    await users.db.asPromise();
    passwordHash = await hashPassword(password);
    const admin = await account('admin', UserRole.ADMIN);
    adminToken = admin.token;
    adminId = admin.id;
    learnerToken = (await account('learner', UserRole.USER)).token;
  }, 120_000);

  beforeEach(async () => {
    await Promise.all([
      languages.deleteMany(),
      categories.deleteMany(),
      scenes.deleteMany(),
      dialogues.deleteMany(),
      attempts.deleteMany(),
    ]);
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await replSet?.stop();
      vi.unstubAllEnvs();
    }
  });

  function api() {
    if (!app) throw new Error('Expected initialized content API.');
    return request(app.getHttpServer());
  }

  function admin(
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    token = adminToken,
  ): HttpTest {
    return api()
      [method](`${prefix}/admin${path}`)
      .auth(token, { type: 'bearer' });
  }

  async function account(name: string, role: UserRole) {
    const email = `${name}@example.test`;
    const user = await users.create({ name, email, role, passwordHash });
    const response = await api()
      .post(`${prefix}/auth/login`)
      .set('Origin', origin)
      .set(CSRF_HEADER, '1')
      .send({ email, password })
      .expect(200);
    const body = response.body as { accessToken: string };
    return { id: user._id.toHexString(), token: body.accessToken };
  }

  async function createLanguage(input: object = languageInput) {
    return id(await admin('post', '/languages').send(input).expect(201));
  }

  async function createCategory(input: object = categoryInput) {
    return id(await admin('post', '/categories').send(input).expect(201));
  }

  async function references() {
    const [languageId, categoryId] = await Promise.all([
      createLanguage(),
      createCategory(),
    ]);
    return { languageId, categoryId };
  }

  function draftInput(
    refs: { languageId: string; categoryId: string },
    changes: object = {},
  ) {
    return {
      title: 'A Conversation at the Cafe',
      ...refs,
      level: 'A2',
      video,
      rightsConfirmed: true,
      ...changes,
    };
  }

  async function createDraft(
    refs: { languageId: string; categoryId: string },
    changes: object = {},
  ) {
    return id(
      await admin('post', '/scenes')
        .send(draftInput(refs, changes))
        .expect(201),
    );
  }

  function dialoguePath(sceneId: string) {
    return `/scenes/${sceneId}/dialogues`;
  }

  function publish(sceneId: string) {
    return admin('post', `/scenes/${sceneId}/publish`);
  }

  describe('Published scene lessons', () => {
    const path = `${prefix}/scenes/listening-at-the-cafe/lesson`;
    const emptyVersion = '0'.repeat(64);

    function loadLesson() {
      return api().get(path).auth(learnerToken, { type: 'bearer' });
    }

    function submit(dialogueId: string, lessonVersion: string, answer: string) {
      return api()
        .post(`${path}/answers`)
        .auth(learnerToken, { type: 'bearer' })
        .send({ dialogueId, lessonVersion, answer });
    }

    async function draftLesson(refs: {
      languageId: string;
      categoryId: string;
    }) {
      const sceneId = await createDraft(refs, {
        slug: 'listening-at-the-cafe',
      });
      const dialogueId = id(
        await admin('post', dialoguePath(sceneId))
          .send({
            ...firstLine,
            text: "Hello, don't stop!",
            speaker: 'Mina',
            hint: 'Listen for a greeting.',
            translations: [
              { languageCode: 'ko', text: '안녕, 멈추지 마!' },
              { languageCode: 'en-us', text: "Hello, don't stop!" },
            ],
          })
          .expect(201),
      );
      return { sceneId, dialogueId };
    }

    it('delivers ordered, answer-free exercises only to signed-in users', async () => {
      const { sceneId, dialogueId } = await draftLesson(await references());
      const secondId = id(
        await admin('post', dialoguePath(sceneId)).send(nextLine).expect(201),
      );
      await api().get(path).expect(401);
      await api()
        .post(`${path}/answers`)
        .send({ dialogueId, lessonVersion: emptyVersion, answer: 'hello' })
        .expect(401);
      await loadLesson().expect(404);
      await submit(dialogueId, emptyVersion, 'hello').expect(404);

      await publish(sceneId).expect(200);
      const response = await loadLesson()
        .expect(200)
        .expect('Cache-Control', 'private, no-store');
      expect(response.body).toMatchObject({
        scene: {
          id: sceneId,
          slug: 'listening-at-the-cafe',
          video,
          dialogueCount: 2,
        },
        lessonVersion: expect.stringMatching(/^[a-f0-9]{64}$/),
      });
      expect(response.body).not.toHaveProperty('scene.revision');
      expect(response.body).not.toHaveProperty('scene.createdBy');
      expect(response.body).toHaveProperty('exercises', [
        {
          dialogueId,
          order: 1,
          startMs: firstLine.startMs,
          endMs: firstLine.endMs,
          speaker: 'Mina',
          hint: 'Listen for a greeting.',
          answerPattern: [
            { length: 5, firstLetter: 'h' },
            { length: 4, firstLetter: 'd' },
            { length: 4, firstLetter: 's' },
          ],
          translations: [{ languageCode: 'ko', text: '안녕, 멈추지 마!' }],
        },
        {
          dialogueId: secondId,
          order: 2,
          startMs: nextLine.startMs,
          endMs: nextLine.endMs,
          speaker: null,
          hint: null,
          answerPattern: [
            { length: 4, firstLetter: 'j' },
            { length: 7, firstLetter: 'w' },
            { length: 3, firstLetter: 'f' },
            { length: 1, firstLetter: 'a' },
            { length: 6, firstLetter: 'f' },
          ],
          translations: [],
        },
      ]);
      const catalog = await api()
        .get(`${prefix}/scenes/listening-at-the-cafe`)
        .expect(200);
      expect(catalog.body).not.toHaveProperty('exercises');
      expect(catalog.body).not.toHaveProperty('lessonVersion');
    });

    it('grades against the matching dialogue and rejects malformed or foreign answers', async () => {
      const refs = await references();
      const { sceneId, dialogueId } = await draftLesson(refs);
      const other = await createDraft(refs, { slug: 'a-different-lesson' });
      const foreignId = id(
        await admin('post', dialoguePath(other)).send(firstLine).expect(201),
      );
      await publish(sceneId).expect(200);
      await publish(other).expect(200);
      const response = await loadLesson().expect(200);
      const { lessonVersion } = response.body as { lessonVersion: string };

      const preview = { dialogueId, lessonVersion, answer: 'Hello, does' };
      await api().post(`${path}/answers/preview`).send(preview).expect(401);
      await api()
        .post(`${path}/answers/preview`)
        .auth(learnerToken, { type: 'bearer' })
        .send(preview)
        .expect(200, { checkedAnswer: 'hello does', matchedPrefix: 8 })
        .expect('Cache-Control', 'private, no-store');
      await api()
        .post(`${path}/answers/preview`)
        .auth(learnerToken, { type: 'bearer' })
        .send({ ...preview, lessonVersion: emptyVersion })
        .expect(409);
      expect(await attempts.countDocuments({ sceneId })).toBe(0);

      await submit(dialogueId, lessonVersion, ' HELLO — Don’t stop. ')
        .expect(200, { dialogueId, correct: true })
        .expect('Cache-Control', 'private, no-store');
      await submit(dialogueId, lessonVersion, 'Please stop.').expect(200, {
        dialogueId,
        correct: false,
      });
      await submit(foreignId, lessonVersion, firstLine.text).expect(404);
      await submit('invalid', lessonVersion, 'hello').expect(400);
      await submit(dialogueId, 'invalid', 'hello').expect(400);
      await submit(dialogueId, lessonVersion, ' ').expect(400);
      const saved = await attempts
        .find({ sceneId })
        .sort({ attemptedAt: 1 })
        .lean();
      expect(saved.map(({ correct }) => correct)).toEqual([true, false]);
      for (const attempt of saved) {
        expect(Object.keys(attempt).sort()).toEqual([
          '__v',
          '_id',
          'attemptedAt',
          'correct',
          'dialogueId',
          'sceneId',
          'sceneRevision',
          'userId',
        ]);
      }
    });

    it('extends a live transcript across admin pages without losing earlier correct answers', async () => {
      const { sceneId, dialogueId } = await draftLesson(await references());
      await publish(sceneId).expect(200);
      const version = (await loadLesson().expect(200)).body as {
        lessonVersion: string;
      };
      await submit(
        dialogueId,
        version.lessonVersion,
        "Hello, don't stop!",
      ).expect(200);

      const importPath = `/scenes/${sceneId}/transcript`;
      const existing = {
        startMs: firstLine.startMs,
        endMs: firstLine.endMs,
        text: "Hello, don't stop!",
      };
      const added = Array.from({ length: 105 }, (_, index) => ({
        startMs: index * 1000,
        endMs: index * 1000 + 900,
        speaker: 'Alex',
        text: `Sentence ${index + 1}.`,
        translations: [{ languageCode: 'ko', text: '문장' }],
      }));
      const transcript = { videoId: video.videoId, cues: [existing, ...added] };
      await admin('put', importPath, learnerToken).send(transcript).expect(403);
      await admin('put', importPath)
        .send({ ...transcript, cues: added })
        .expect(409);
      await admin('put', importPath)
        .send({ ...transcript, cues: [existing, ...added, added[0]] })
        .expect(409);
      expect((await loadLesson().expect(200)).body).toHaveProperty(
        'lessonVersion',
        version.lessonVersion,
      );

      const imported = await admin('put', importPath)
        .send(transcript)
        .expect(200);
      expect(imported.body).toMatchObject({
        added: 105,
        dialogueCount: 106,
        scene: { status: 'PUBLISHED', video: { startMs: 0 } },
      });
      const repeated = await admin('put', importPath)
        .send(transcript)
        .expect(200);
      expect(repeated.body).toMatchObject({ added: 0, dialogueCount: 106 });
      const lesson = await loadLesson().expect(200);
      expect(lesson.body).toHaveProperty('scene.dialogueCount', 106);
      expect(lesson.body).toHaveProperty('exercises.length', 106);
      expect(lesson.body).toHaveProperty('exercises.0.speaker', 'Alex');
      expect(lesson.body).toHaveProperty(
        'exercises.105.dialogueId',
        dialogueId,
      );
      await submit(
        dialogueId,
        version.lessonVersion,
        "Hello, don't stop!",
      ).expect(409);
      const saved = await api()
        .get(`${prefix}/users/me/progress/listening-at-the-cafe`)
        .auth(learnerToken, { type: 'bearer' })
        .expect(200);
      expect(saved.body).toMatchObject({
        totalExercises: 106,
        correctExercises: 1,
        attemptCount: 1,
        completed: false,
      });
      const page = await admin('get', dialoguePath(sceneId))
        .query({ page: 2, limit: 100 })
        .expect(200);
      expect(page.body).toHaveProperty('items.length', 6);
    });

    it('counts each submission and each correct exercise separately for the signed-in learner', async () => {
      const refs = await references();
      const { sceneId, dialogueId } = await draftLesson(refs);
      const secondId = id(
        await admin('post', dialoguePath(sceneId)).send(nextLine).expect(201),
      );
      await publish(sceneId).expect(200);
      const progress = `${prefix}/users/me/progress`;
      const path = `${progress}/listening-at-the-cafe`;
      const learner = { type: 'bearer' } as const;
      await api().get(path).expect(401);
      const empty = await api()
        .get(path)
        .auth(learnerToken, learner)
        .expect(200);
      expect(empty.body).toMatchObject({
        totalExercises: 2,
        attemptCount: 0,
        completed: false,
        lastAttemptAt: null,
      });

      const { body } = await loadLesson().expect(200);
      const { lessonVersion } = body as { lessonVersion: string };
      await Promise.all([
        submit(dialogueId, lessonVersion, "Hello, don't stop!").expect(200),
        submit(dialogueId, lessonVersion, 'Wrong answer.').expect(200),
        submit(secondId, lessonVersion, nextLine.text).expect(200),
      ]);
      const stats = {
        attemptCount: 3,
        attemptedExercises: 2,
        correctExercises: 2,
        completed: true,
      };
      const detail = await api()
        .get(path)
        .auth(learnerToken, learner)
        .expect(200)
        .expect('Cache-Control', 'private, no-store');
      expect(detail.body).toMatchObject({ scene: { id: sceneId }, ...stats });
      const page = await api()
        .get(progress)
        .query({ limit: 1 })
        .auth(learnerToken, learner)
        .expect(200);
      expect(page.body).toMatchObject({
        items: [{ scene: { id: sceneId }, ...stats }],
        pagination: { total: 1 },
      });
      const otherScene = await createDraft(refs, {
        slug: 'second-progress-scene',
      });
      const otherDialogue = id(
        await admin('post', dialoguePath(otherScene))
          .send(firstLine)
          .expect(201),
      );
      await publish(otherScene).expect(200);
      const otherLesson = `${prefix}/scenes/second-progress-scene/lesson`;
      const otherVersion = (
        await api().get(otherLesson).auth(learnerToken, learner).expect(200)
      ).body as { lessonVersion: string };
      await api()
        .post(`${otherLesson}/answers`)
        .auth(learnerToken, learner)
        .send({
          dialogueId: otherDialogue,
          lessonVersion: otherVersion.lessonVersion,
          answer: 'wrong',
        })
        .expect(200);
      const newest = await api()
        .get(progress)
        .query({ limit: 1 })
        .auth(learnerToken, learner)
        .expect(200);
      expect(newest.body).toMatchObject({
        items: [{ scene: { id: otherScene }, attemptCount: 1 }],
        pagination: { total: 2 },
      });
      const older = await api()
        .get(progress)
        .query({ limit: 1, page: 2 })
        .auth(learnerToken, learner)
        .expect(200);
      expect(older.body).toMatchObject({
        items: [{ scene: { id: sceneId }, ...stats }],
        pagination: { total: 2 },
      });
      const otherUser = await api()
        .get(progress)
        .auth(adminToken, learner)
        .expect(200);
      expect(otherUser.body).toMatchObject({
        items: [],
        pagination: { total: 0 },
      });
      const otherDetail = await api()
        .get(path)
        .auth(adminToken, learner)
        .expect(200);
      expect(otherDetail.body).toMatchObject({
        attemptCount: 0,
        correctExercises: 0,
      });
      await api()
        .get(progress)
        .query({ userId: adminId })
        .auth(learnerToken, learner)
        .expect(400);
    });

    it('rejects old lesson versions after publication changes and hides unavailable scenes', async () => {
      const refs = await references();
      const { sceneId, dialogueId } = await draftLesson(refs);
      await publish(sceneId).expect(200);
      const first = await loadLesson().expect(200);
      const original = first.body as { lessonVersion: string };
      await submit(
        dialogueId,
        original.lessonVersion,
        "Hello, don't stop!",
      ).expect(200);
      const progress = `${prefix}/users/me/progress/listening-at-the-cafe`;

      await admin('post', `/scenes/${sceneId}/unpublish`).expect(200);
      await loadLesson().expect(404);
      await submit(dialogueId, original.lessonVersion, 'hello').expect(404);
      await admin('patch', `/dialogues/${dialogueId}`)
        .send({ text: 'It is time to go.' })
        .expect(200);
      await publish(sceneId).expect(200);
      await submit(dialogueId, original.lessonVersion, 'hello').expect(409);
      const republished = await api()
        .get(progress)
        .auth(learnerToken, { type: 'bearer' })
        .expect(200);
      expect(republished.body).toMatchObject({
        attemptCount: 0,
        completed: false,
      });
      expect(await attempts.countDocuments({ sceneId })).toBe(1);
      const second = await loadLesson().expect(200);
      const current = second.body as { lessonVersion: string };
      expect(current.lessonVersion).not.toBe(original.lessonVersion);
      await submit(
        dialogueId,
        current.lessonVersion,
        'It is time to go.',
      ).expect(200, { dialogueId, correct: true });

      for (const [collection, ref] of [
        ['categories', refs.categoryId],
        ['languages', refs.languageId],
      ]) {
        await admin('patch', `/${collection}/${ref}`)
          .send({ isActive: false })
          .expect(200);
        await loadLesson().expect(404);
        await api()
          .get(progress)
          .auth(learnerToken, { type: 'bearer' })
          .expect(404);
        await submit(
          dialogueId,
          current.lessonVersion,
          'It is time to go.',
        ).expect(404);
        await admin('patch', `/${collection}/${ref}`)
          .send({ isActive: true })
          .expect(200);
        await loadLesson().expect(200);
      }
      await admin('post', `/scenes/${sceneId}/archive`).expect(200);
      await loadLesson().expect(404);
      await submit(
        dialogueId,
        current.lessonVersion,
        'It is time to go.',
      ).expect(404);
    });
  });

  it('validates language codes and ordered levels, and excludes inactive languages', async () => {
    const languageId = await createLanguage({ ...languageInput, code: ' EN ' });
    const found = await api().get(`${prefix}/languages/EN`).expect(200);
    expect(found.body).toMatchObject({
      id: languageId,
      code: 'en',
      levels: [a1, a2],
    });
    await admin('get', `/languages/${languageId}`).expect(200);
    await admin('post', '/languages').send(languageInput).expect(409);
    await admin('post', '/languages')
      .send({
        ...languageInput,
        code: 'ko',
        levels: [a1, { ...a1, code: ' a1 ', sortOrder: 2 }],
      })
      .expect(400);
    await admin('post', '/languages')
      .send({ ...languageInput, code: 'ko', levels: [a2, a1] })
      .expect(400);
    await admin('post', '/languages')
      .send({ ...languageInput, code: 'ko', levels: [[a1]] })
      .expect(400);
    await admin('patch', `/languages/${languageId}`)
      .send({ code: 'ko' })
      .expect(400);
    await admin('patch', `/languages/${languageId}`)
      .send({ isActive: false })
      .expect(200);
    await api().get(`${prefix}/languages`).expect(200, []);
    await api().get(`${prefix}/languages/en`).expect(404);
    const list = await admin('get', '/languages')
      .query({ limit: 1 })
      .expect(200);
    expect(list.body).toMatchObject({
      items: [{ isActive: false }],
      pagination: { page: 1, limit: 1, total: 1, totalPages: 1 },
    });
  });

  it('protects scene levels while allowing new levels for future content', async () => {
    const refs = await references();
    await createDraft(refs);
    await admin('patch', `/languages/${refs.languageId}`)
      .send({ levels: [a1] })
      .expect(409);
    await admin('patch', `/languages/${refs.languageId}`)
      .send({
        levels: [a1, a2, { code: 'B1', label: 'Intermediate', sortOrder: 3 }],
      })
      .expect(200);
  });

  it('serializes level removal with scene creation that references the level', async () => {
    const refs = await references();
    const [scene, language] = await Promise.all([
      admin('post', '/scenes').send(draftInput(refs)),
      admin('patch', `/languages/${refs.languageId}`).send({ levels: [a1] }),
    ]);
    if (scene.status === 201) {
      expect(language.status).toBe(409);
    } else {
      expect([scene.status, language.status]).toEqual([400, 200]);
      expect(await scenes.countDocuments()).toBe(0);
    }
  });

  it('validates category slugs and URLs and uses stable public order', async () => {
    const hidden = await createCategory({
      name: 'Hidden',
      slug: 'hidden',
      sortOrder: 0,
    });
    const first = await createCategory({
      name: 'Cartoons',
      slug: ' Cartoons ',
      sortOrder: 1,
    });
    const second = await createCategory({
      ...categoryInput,
      sortOrder: 1,
      imageUrl: 'https://example.test/image.png',
    });
    await admin('post', '/categories')
      .send({ ...categoryInput, slug: ' DAILY-LIFE ' })
      .expect(409);
    await admin('post', '/categories')
      .send({
        ...categoryInput,
        slug: 'other',
        imageUrl: 'javascript:alert(1)',
      })
      .expect(400);
    await admin('patch', `/categories/${second}`)
      .send({ slug: 'cartoons' })
      .expect(409);
    await admin('patch', `/categories/${hidden}`)
      .send({ isActive: false })
      .expect(200);
    await api().get(`${prefix}/categories/hidden`).expect(404);
    await api().get(`${prefix}/categories/cartoons`).expect(200);
    const list = await api().get(`${prefix}/categories`).expect(200);
    expect(list.body).toMatchObject([{ id: first }, { id: second }]);
    await admin('get', `/categories/${hidden}`).expect(200);
    const adminList = await admin('get', '/categories')
      .query({ page: 2, limit: 2 })
      .expect(200);
    expect(adminList.body).toMatchObject({
      items: [{ id: second }],
      pagination: { page: 2, limit: 2, total: 3, totalPages: 2 },
    });
  });

  it('creates drafts with safe server-owned fields and rejects malformed scene data', async () => {
    const refs = await references();
    const input = draftInput(refs);
    const created = await admin('post', '/scenes').send(input).expect(201);
    expect(created.body).toMatchObject({
      slug: 'a-conversation-at-the-cafe',
      status: 'DRAFT',
      publishedAt: null,
      durationMs: 40000,
      createdBy: adminId,
    });
    expect(created.body).not.toHaveProperty('revision');
    await admin('get', '/scenes/not-an-id').expect(400);
    await admin('get', `/scenes/${new Types.ObjectId().toHexString()}`).expect(
      404,
    );
    await admin('post', '/scenes').send(input).expect(409);
    await admin('post', '/scenes')
      .send({ ...input, languageId: new Types.ObjectId().toHexString() })
      .expect(404);
    await admin('post', '/scenes')
      .send({ ...input, categoryId: new Types.ObjectId().toHexString() })
      .expect(404);
    await admin('post', '/scenes')
      .send({ ...input, level: 'B2' })
      .expect(400);
    await admin('post', '/scenes')
      .send({ ...input, video: { ...video, videoId: 'https://example.test' } })
      .expect(400);
    await admin('post', '/scenes')
      .send({ ...input, video: { ...video, endMs: video.startMs } })
      .expect(400);
    await admin('post', '/scenes')
      .send({ ...input, createdBy: refs.languageId, status: 'PUBLISHED' })
      .expect(400);
    await admin('post', '/scenes')
      .send({ ...input, video: { ...video, embedCode: '<iframe>' } })
      .expect(400);
    await admin('patch', `/scenes/${id(created)}`)
      .send({ video: null })
      .expect(400);
    await api().get(`${prefix}/scenes/a-conversation-at-the-cafe`).expect(404);
    const publicList = await api().get(`${prefix}/scenes`).expect(200);
    expect(publicList.body).toMatchObject({
      items: [],
      pagination: { total: 0 },
    });
  });

  it('validates dialogue intervals and translations while preserving Hangul and punctuation', async () => {
    const sceneId = await createDraft(await references());
    const path = dialoguePath(sceneId);
    const translations = [
      { languageCode: ' UZ ', text: 'Bu yerda nima qilyapsan?' },
    ];
    const created = await admin('post', path)
      .send({ ...firstLine, translations })
      .expect(201);
    expect(created.body).toMatchObject({
      text: firstLine.text,
      translations: [{ ...translations[0], languageCode: 'uz' }],
    });
    await admin('get', `/dialogues/${id(created)}`).expect(200);
    await admin('post', dialoguePath(new Types.ObjectId().toHexString()))
      .send(firstLine)
      .expect(404);
    await admin('post', path)
      .send({ ...nextLine, order: 1 })
      .expect(409);
    await admin('post', path)
      .send({ ...nextLine, startMs: nextLine.endMs })
      .expect(400);
    await admin('post', path)
      .send({ ...nextLine, endMs: video.endMs + 1 })
      .expect(400);
    await admin('post', path)
      .send({ ...nextLine, startMs: firstLine.endMs - 1 })
      .expect(409);
    await admin('post', path)
      .send({ ...nextLine, text: '  ' })
      .expect(400);
    await admin('post', path)
      .send({
        ...nextLine,
        translations: [
          translations[0],
          { ...translations[0], languageCode: 'uz' },
        ],
      })
      .expect(400);
    await admin('post', path)
      .send({ ...nextLine, translations: [translations] })
      .expect(400);
    await admin('patch', `/dialogues/${id(created)}`)
      .send({ sceneId: new Types.ObjectId().toHexString() })
      .expect(400);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ video: { ...video, startMs: firstLine.startMs + 1 } })
      .expect(409);
    const korean = await createLanguage({
      ...languageInput,
      code: 'ko',
      name: 'Korean',
      nativeName: '한국어',
    });
    await admin('patch', `/scenes/${sceneId}`)
      .send({ languageId: korean })
      .expect(409);
    await admin('delete', `/dialogues/${id(created)}`).expect(204);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ languageId: korean })
      .expect(200);
  });

  it('reorders existing IDs atomically and rejects incomplete, foreign, repeated and nonchronological IDs', async () => {
    const refs = await references();
    const sceneId = await createDraft(refs);
    const other = await createDraft(refs, { title: 'Other scene' });
    const path = dialoguePath(sceneId);
    const early = id(
      await admin('post', path)
        .send({ ...firstLine, order: 2 })
        .expect(201),
    );
    const late = id(
      await admin('post', path)
        .send({ ...nextLine, order: 1 })
        .expect(201),
    );
    const foreign = id(
      await admin('post', dialoguePath(other)).send(firstLine).expect(201),
    );

    await admin('put', `${path}/order`)
      .send({ dialogueIds: [early] })
      .expect(400);
    await admin('put', `${path}/order`)
      .send({ dialogueIds: [early, early.toUpperCase()] })
      .expect(400);
    await admin('put', `${path}/order`)
      .send({ dialogueIds: [early, foreign] })
      .expect(400);
    await admin('put', `${path}/order`)
      .send({ dialogueIds: [late, early] })
      .expect(409);
    const reordered = await admin('put', `${path}/order`)
      .send({ dialogueIds: [early, late] })
      .expect(200);
    expect(reordered.body).toMatchObject([
      { id: early, order: 1 },
      { id: late, order: 2 },
    ]);
    const listed = await admin('get', path).expect(200);
    expect(listed.body).toMatchObject({
      items: [
        { id: early, order: 1 },
        { id: late, order: 2 },
      ],
    });
    expect(await dialogues.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { sceneId: 1, order: 1 },
          unique: true,
        }),
      ]),
    );
  });

  it('rolls back temporary orders if the final bulk write fails', async () => {
    const sceneId = await createDraft(await references());
    const path = dialoguePath(sceneId);
    const early = id(
      await admin('post', path)
        .send({ ...firstLine, order: 3 })
        .expect(201),
    );
    const late = id(
      await admin('post', path)
        .send({ ...nextLine, order: 4 })
        .expect(201),
    );

    const bulkWrite = dialogues.bulkWrite.bind(dialogues);
    const writes = vi
      .spyOn(dialogues, 'bulkWrite')
      .mockImplementationOnce((...args) => bulkWrite(...args))
      .mockRejectedValueOnce(
        new mongo.MongoServerError({
          message: 'Synthetic write failure',
          code: 2,
        }),
      );
    try {
      await admin('put', `${path}/order`)
        .send({ dialogueIds: [early, late] })
        .expect(503, {
          statusCode: 503,
          message: 'Database operation unavailable.',
        });
      expect(writes).toHaveBeenCalledTimes(2);
    } finally {
      writes.mockRestore();
    }
    const listed = await admin('get', path).expect(200);
    expect(listed.body).toMatchObject({
      items: [
        { id: early, order: 3 },
        { id: late, order: 4 },
      ],
    });
  });

  it('requires rights, active references, and contiguous valid dialogues before publication', async () => {
    const refs = await references();
    const sceneId = await createDraft(refs, { rightsConfirmed: false });
    const path = dialoguePath(sceneId);
    await publish(sceneId).expect(409);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ rightsConfirmed: true })
      .expect(200);
    await publish(sceneId).expect(409);
    const dialogueId = id(
      await admin('post', path)
        .send({ ...firstLine, order: 2 })
        .expect(201),
    );
    await publish(sceneId).expect(409);
    await admin('patch', `/dialogues/${dialogueId}`)
      .send({ order: 1 })
      .expect(200);
    await admin('patch', `/categories/${refs.categoryId}`)
      .send({ isActive: false })
      .expect(200);
    await publish(sceneId).expect(409);
    await admin('patch', `/categories/${refs.categoryId}`)
      .send({ isActive: true })
      .expect(200);
    await admin('patch', `/languages/${refs.languageId}`)
      .send({ isActive: false })
      .expect(200);
    await publish(sceneId).expect(409);
    await admin('patch', `/languages/${refs.languageId}`)
      .send({ isActive: true })
      .expect(200);
    await scenes.collection.updateOne(
      { _id: new Types.ObjectId(sceneId) },
      { $set: { title: '  ' } },
    );
    await publish(sceneId).expect(409);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ title: 'A Conversation at the Cafe' })
      .expect(200);
    const published = await publish(sceneId).expect(200);
    expect(published.body).toMatchObject({
      status: 'PUBLISHED',
      publishedAt: expect.any(String),
    });
  });

  it('serializes publishing with a dialogue edit that would invalidate publication', async () => {
    const sceneId = await createDraft(await references());
    const dialogueId = id(
      await admin('post', dialoguePath(sceneId)).send(firstLine).expect(201),
    );
    const [publication, edit] = await Promise.all([
      publish(sceneId),
      admin('patch', `/dialogues/${dialogueId}`).send({ order: 2 }),
    ]);
    const scene = await scenes.findById(sceneId).orFail();
    const line = await dialogues.findById(dialogueId).orFail();
    if (publication.status === 200) {
      expect([edit.status, scene.status, line.order]).toEqual([
        409,
        'PUBLISHED',
        1,
      ]);
    } else {
      expect([
        publication.status,
        edit.status,
        scene.status,
        line.order,
      ]).toEqual([409, 200, 'DRAFT', 2]);
    }
  });

  it('enforces lifecycle transitions, freeze rules and a stable published slug', async () => {
    const sceneId = await createDraft(await references());
    const path = dialoguePath(sceneId);
    const dialogueId = id(
      await admin('post', path).send(firstLine).expect(201),
    );
    const url = `${prefix}/scenes/a-conversation-at-the-cafe`;
    await admin('post', `/scenes/${sceneId}/restore`).expect(409);
    await publish(sceneId).expect(200);
    await publish(sceneId).expect(409);
    await api().get(url).expect(200);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ title: 'Changed' })
      .expect(409);
    await admin('patch', `/dialogues/${dialogueId}`)
      .send({ text: 'Changed' })
      .expect(409);
    await admin('delete', `/dialogues/${dialogueId}`).expect(409);
    await admin('post', path).send(nextLine).expect(409);
    await admin('put', `${path}/order`)
      .send({ dialogueIds: [dialogueId] })
      .expect(409);
    await admin('post', `/scenes/${sceneId}/unpublish`).expect(200);
    await api().get(url).expect(404);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ slug: 'different' })
      .expect(409);
    await admin('patch', `/scenes/${sceneId}`)
      .send({ title: 'Revised title' })
      .expect(200);
    await publish(sceneId).expect(200);
    await admin('post', `/scenes/${sceneId}/archive`).expect(200);
    await api().get(url).expect(404);
    await admin('get', `/dialogues/${dialogueId}`).expect(200);
    await admin('post', `/scenes/${sceneId}/restore`).expect(200);
    await api().get(url).expect(404);
    await publish(sceneId).expect(200);
    await api().get(url).expect(200);
  });

  it('filters and sorts public scenes, paginates, and exposes only catalog data', async () => {
    const refs = await references();
    const korean = await createLanguage({
      ...languageInput,
      name: 'Korean',
      nativeName: '한국어',
      code: 'ko',
    });
    const cartoons = await createCategory({
      name: 'Cartoons',
      slug: 'cartoons',
    });
    const cafe = await createDraft(refs, {
      title: 'B Cafe [drafting]',
      slug: 'b-cafe',
    });
    const alpha = await createDraft(
      { languageId: korean, categoryId: cartoons },
      { title: 'A Cartoons', slug: 'a-cartoons', level: 'A1' },
    );
    const archive = await createDraft(refs, { title: 'Archived Fiction' });
    await createDraft(refs, { title: 'Draft Fiction' });
    for (const sceneId of [cafe, alpha, archive]) {
      await admin('post', dialoguePath(sceneId))
        .send({
          ...firstLine,
          hint: 'Private hint',
          translations: [{ languageCode: 'ko', text: '비공개' }],
        })
        .expect(201);
      await publish(sceneId).expect(200);
    }
    await admin('post', `/scenes/${archive}/archive`).expect(200);
    const url = `${prefix}/scenes`;
    const result = await api()
      .get(url)
      .query({
        language: 'EN',
        category: 'daily-life',
        level: 'a2',
        search: '[drafting]',
        limit: 1,
      })
      .expect(200);
    expect(result.body).toEqual({
      items: [
        {
          id: cafe,
          title: 'B Cafe [drafting]',
          slug: 'b-cafe',
          language: { code: 'en', name: 'English' },
          category: { slug: 'daily-life', name: 'Everyday Fiction' },
          level: 'A2',
          thumbnailUrl: `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`,
          durationMs: 40000,
          dialogueCount: 1,
        },
      ],
      pagination: { page: 1, limit: 1, total: 1, totalPages: 1 },
    });
    const sorted = await api()
      .get(url)
      .query({ sort: 'title', limit: 1 })
      .expect(200);
    expect(sorted.body).toMatchObject({
      items: [{ id: alpha }],
      pagination: { total: 2, totalPages: 2 },
    });
    const oldest = await api().get(url).query({ sort: 'oldest' }).expect(200);
    expect(oldest.body).toMatchObject({ items: [{ id: cafe }, { id: alpha }] });
    const detail = await api().get(`${url}/b-cafe`).expect(200);
    expect(detail.body).toMatchObject({
      video,
      durationMs: 40000,
      dialogueCount: 1,
    });
    expect(JSON.stringify(detail.body)).not.toMatch(
      /translations|createdBy|revision|hint|Private|비공개|여기서/,
    );
    await api().get(url).query({ limit: 51, sort: 'invalid' }).expect(400);
    await api().get(url).query({ 'search[$ne]': '' }).expect(400);
    const adminList = await admin('get', '/scenes')
      .query({
        status: 'ARCHIVED',
        language: 'en',
        category: 'daily-life',
        level: 'A2',
        search: 'Archived',
      })
      .expect(200);
    expect(adminList.body).toMatchObject({
      items: [{ id: archive }],
      pagination: { total: 1 },
    });

    for (const [collection, ref] of [
      ['categories', refs.categoryId],
      ['languages', refs.languageId],
    ]) {
      await admin('patch', `/${collection}/${ref}`)
        .send({ isActive: false })
        .expect(200);
      await api().get(`${url}/b-cafe`).expect(404);
      const hidden = await api().get(url).query({ language: 'en' }).expect(200);
      expect(hidden.body).toMatchObject({
        items: [],
        pagination: { total: 0 },
      });
      expect((await scenes.findById(cafe).orFail()).status).toBe('PUBLISHED');
      await admin('patch', `/${collection}/${ref}`)
        .send({ isActive: true })
        .expect(200);
      await api().get(`${url}/b-cafe`).expect(200);
    }
  });

  it('requires a current admin role, active user, and active session on all content controllers', async () => {
    const paths = [
      '/languages',
      '/categories',
      '/scenes',
      `/scenes/${new Types.ObjectId().toHexString()}/dialogues`,
    ];
    for (const path of paths) {
      await api().get(`${prefix}/admin${path}`).expect(401);
      await admin('get', path, learnerToken).expect(403);
    }
    await admin('get', '/languages').expect(200);
    const blocked = await account('blocked-admin', UserRole.ADMIN);
    await users.updateOne(
      { _id: blocked.id },
      { $set: { status: UserStatus.BLOCKED } },
    );
    await admin('post', '/categories', blocked.token)
      .send(categoryInput)
      .expect(401);
    const revoked = await account('revoked-admin', UserRole.ADMIN);
    await sessions.updateMany(
      { userId: revoked.id },
      { $set: { revokedAt: new Date() } },
    );
    await admin('post', '/languages', revoked.token)
      .send(languageInput)
      .expect(401);
  });

  it('seeds only the requested metadata and preserves customized records on repeat runs', async () => {
    await seedInitialContent(languages.db);
    expect(await languages.find().sort({ code: 1 }).lean()).toMatchObject([
      {
        code: 'en',
        levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((code) => ({ code })),
      },
      {
        code: 'ko',
        nativeName: '한국어',
        levels: [1, 2, 3, 4, 5, 6].map((level) => ({ code: `TOPIK_${level}` })),
      },
    ]);
    expect(await categories.distinct('slug')).toEqual([
      'cartoons',
      'daily-life',
      'k-dramas',
      'movies',
    ]);
    await languages.updateOne(
      { code: 'en' },
      { $set: { name: 'Customized English', isActive: false } },
    );
    await categories.updateOne(
      { slug: 'movies' },
      { $set: { name: 'Customized Movies' } },
    );
    const before = await languages.findOne({ code: 'en' }).lean().orFail();
    await seedInitialContent(languages.db);
    expect(await languages.countDocuments()).toBe(2);
    expect(await categories.countDocuments()).toBe(4);
    expect(await categories.findOne({ slug: 'movies' }).lean()).toMatchObject({
      name: 'Customized Movies',
    });
    expect(await languages.findOne({ code: 'en' }).lean()).toEqual(before);
    expect(await scenes.countDocuments()).toBe(0);
    expect(await dialogues.countDocuments()).toBe(0);
  });

  it('documents catalog and learner lesson contracts in Swagger', async () => {
    const response = await api().get('/api/docs-json').expect(200);
    expect(response.body).toMatchObject({
      paths: {
        '/api/v1/languages': { get: expect.any(Object) },
        '/api/v1/categories': { get: expect.any(Object) },
        '/api/v1/scenes': {
          get: {
            parameters: expect.arrayContaining([
              {
                name: 'level',
                in: 'query',
                required: false,
                schema: { type: 'string', example: 'A2' },
              },
            ]),
          },
        },
        '/api/v1/admin/scenes/{id}/publish': {
          post: { security: [{ bearer: [] }] },
        },
        '/api/v1/admin/scenes/{sceneId}/dialogues/order': {
          put: { requestBody: expect.any(Object) },
        },
        '/api/v1/scenes/{slug}/lesson': {
          get: { security: [{ bearer: [] }] },
        },
        '/api/v1/scenes/{slug}/lesson/answers': {
          post: {
            security: [{ bearer: [] }],
            requestBody: expect.any(Object),
            responses: { '200': expect.any(Object), '409': expect.any(Object) },
          },
        },
      },
      components: {
        schemas: {
          VideoSourceDto: { properties: { provider: { enum: ['YOUTUBE'] } } },
          DialogueTranslationDto: {
            properties: { languageCode: { type: 'string' } },
          },
          LessonAnswerResultDto: {
            properties: { correct: { type: 'boolean' } },
          },
        },
      },
    });
  });
});
