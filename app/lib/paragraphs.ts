export interface Segment {
  text: string;
  /** A stage direction, brackets included. */
  act: boolean;
}

/** About four lines on a desktop, from where an unbroken quote reads as a wall of text. */
const LONG_QUOTE = 225;

/** Speech needed on both sides of a break, so a short remark never stands alone. */
const MIN_SPEECH = 30;

/** From here a closing direction describes the scene, not how the line is said. */
const LONG_DIRECTION = 40;

const SENTENCE_END = /[.!?\u2026][.!?\u2026"'\u201d\u2019]*\s*$/;

export function isLongQuote(text: string): boolean {
  return text.length >= LONG_QUOTE;
}

function segmentize(text: string): Segment[] {
  return text
    .split(/(\[[^\]]*\])/)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, act: part.startsWith('[') }));
}

function speechLength(segments: Segment[]): number {
  return segments.reduce((sum, { text, act }) => sum + (act ? 0 : text.trim().length), 0);
}

function trimEnds(segments: Segment[]): Segment[] {
  return segments
    .map(({ text, act }, index) => {
      const start = index === 0 ? text.trimStart() : text;
      return { text: index === segments.length - 1 ? start.trimEnd() : start, act };
    })
    .filter(({ text }) => text.length > 0);
}

/**
 * Splits a quote into paragraphs of speech and stage directions.
 *
 * Every blank line in the text starts a paragraph. A long quote also breaks before a direction,
 * where the speaker pauses or turns to someone else, as long as the sentence before it is finished
 * and there is enough speech on both sides. A long direction that closes a quote stands alone.
 */
export function toParagraphs(text: string): Segment[][] {
  const blocks = text.split('\n\n').map(segmentize);
  const paragraphs = isLongQuote(text) ? blocks.flatMap(breakAtDirections) : blocks;
  return paragraphs.flatMap(splitClosingDirection);
}

function splitClosingDirection(segments: Segment[]): Segment[][] {
  const last = segments.at(-1);
  const before = segments.at(-2);
  const splits =
    last?.act && last.text.length >= LONG_DIRECTION && SENTENCE_END.test(before?.text ?? '');
  return splits ? [trimEnds(segments.slice(0, -1)), [last]] : [segments];
}

function breakAtDirections(segments: Segment[]): Segment[][] {
  const paragraphs: Segment[][] = [[]];
  segments.forEach((segment, index) => {
    const current = paragraphs.at(-1)!;
    const breaks =
      segment.act &&
      SENTENCE_END.test(segments[index - 1]?.text ?? '') &&
      speechLength(current) >= MIN_SPEECH &&
      speechLength(segments.slice(index)) >= MIN_SPEECH;
    if (breaks) paragraphs.push([segment]);
    else current.push(segment);
  });
  return paragraphs.map(trimEnds);
}
