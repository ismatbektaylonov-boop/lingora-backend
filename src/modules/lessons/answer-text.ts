export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc\uff07]/gu, '')
    .replace(/\p{P}+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function countMatchingPrefix(answer: string, reference: string): number {
  const expected = graphemes.segment(reference)[Symbol.iterator]();
  let matched = 0;
  for (const { segment } of graphemes.segment(answer)) {
    const next = expected.next();
    if (next.done || next.value.segment !== segment) break;
    matched++;
  }
  return matched;
}

export function answerPattern(value: string) {
  const normalized = normalizeAnswer(value);
  if (!normalized) return [];
  return normalized.split(' ').map((word) => {
    const characters = Array.from(
      graphemes.segment(word),
      ({ segment }) => segment,
    );
    return { length: characters.length, firstLetter: characters[0] };
  });
}
