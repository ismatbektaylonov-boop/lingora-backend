import {
  assertChronological,
  validateDialogue,
} from '../dialogues/dialogue-validation.js';
import { validateLanguageLevels } from '../languages/language-levels.js';
import { titlePattern } from './scene-catalog.js';
import { VideoProvider } from './scene.schema.js';
import {
  sceneDuration,
  slugFromTitle,
  validateVideoSource,
} from './video-source.js';

const video = {
  provider: VideoProvider.YOUTUBE,
  videoId: 'Fictional01',
  startMs: 120000,
  endMs: 160000,
};

describe('Content validation rules', () => {
  it('validates original-source millisecond timestamps and derives duration', () => {
    expect(() => validateVideoSource(video)).not.toThrow();
    expect(sceneDuration(video)).toBe(40000);
    expect(() =>
      validateVideoSource({ ...video, startMs: 120000.5 }),
    ).toThrow();
    expect(() =>
      validateVideoSource({ ...video, endMs: video.startMs }),
    ).toThrow();
    expect(() =>
      validateVideoSource({ ...video, videoId: 'https://example.test' }),
    ).toThrow();
  });

  it('uses literal title search and generates validated slugs', () => {
    const pattern = titlePattern('A [scene].');
    expect(pattern.test('a [scene].')).toBe(true);
    expect(pattern.test('A scene.')).toBe(false);
    expect(slugFromTitle('  Café  scenes   ', 'id')).toBe('cafe-scenes');
    expect(slugFromTitle('한국어', 'id')).toBe('scene-id');
  });

  it('allows dialogue boundaries to touch and detects overlap in playback order', () => {
    const first = {
      order: 1,
      startMs: 120000,
      endMs: 121000,
      text: '안녕하세요!',
      translations: [],
    };
    expect(() => validateDialogue(first, video)).not.toThrow();
    expect(() =>
      validateDialogue({ ...first, startMs: video.startMs - 1 }, video),
    ).toThrow();
    expect(() =>
      assertChronological([first, { startMs: 121000, endMs: 122000 }]),
    ).not.toThrow();
    expect(() =>
      assertChronological([first, { startMs: 120500, endMs: 122000 }]),
    ).toThrow();
  });

  it('rejects duplicate and unordered language levels', () => {
    const first = { code: 'A1', label: 'Beginner', sortOrder: 1 };
    expect(() =>
      validateLanguageLevels([
        first,
        { code: 'A2', label: 'Elementary', sortOrder: 2 },
      ]),
    ).not.toThrow();
    expect(() =>
      validateLanguageLevels([first, { ...first, sortOrder: 2 }]),
    ).toThrow();
    expect(() =>
      validateLanguageLevels([first, { ...first, code: 'A2' }]),
    ).toThrow();
  });
});
