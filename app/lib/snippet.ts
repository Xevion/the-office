import { encodeSearchTerms } from '@/composables/useQuoteSearch';
import { plainWord, WORD_BOUNDARY } from '@/lib/searchMatch';
import type { QueryWord } from '@/lib/searchMatch';

export interface SnippetSegment {
  text: string;
  matched: boolean;
}

export interface Snippet {
  segments: SnippetSegment[];
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
}

const IS_WORD = /[\p{L}\p{N}]/u;

/** Merges neighbors of a kind, so a phrase is highlighted in one piece. */
function joinSegments(segments: SnippetSegment[]): SnippetSegment[] {
  const joined: SnippetSegment[] = [];
  for (const { text, matched } of segments) {
    const last = joined.at(-1);
    if (last?.matched === matched) last.text += text;
    else joined.push({ text, matched });
  }
  return joined;
}

/** Marks every run of parts that spells out the whole query, spaces included. */
function findPhrase(plain: string[], words: QueryWord[]): boolean[] | null {
  const matched = plain.map(() => false);
  // Words and the gaps between them alternate, so the next word is always two parts on.
  const span = (words.length - 1) * 2;
  plain.forEach((_, start) => {
    const spelled = words.every(({ word }, i) => {
      const part = plain[start + i * 2];
      return word !== '' && (i < words.length - 1 ? part === word : part?.startsWith(word));
    });
    if (spelled) matched.fill(true, start, start + span + 1);
  });
  return matched.includes(true) ? matched : null;
}

/** Marks each query word as written, or by sound where the text never spells it that way. */
function findMatches(parts: string[], words: QueryWord[]): boolean[] {
  const plain = parts.map((part) => (IS_WORD.test(part) ? plainWord(part) : ''));
  const phrase = words.length > 1 ? findPhrase(plain, words) : null;
  if (phrase) return phrase;
  const matched = parts.map(() => false);
  for (const { word, terms } of words) {
    const spelled = plain.map((part) => word !== '' && part.startsWith(word));
    // A lone letter is what is left of `'s`, and would match half the text.
    const sounds = terms.filter((term) => term.length > 1 || terms.length === 1);
    const found = spelled.includes(true)
      ? spelled
      : plain.map(
          (part, i) =>
            part !== '' &&
            encodeSearchTerms(parts[i]!).some((token) =>
              sounds.some((term) => token.startsWith(term)),
            ),
        );
    found.forEach((hit, i) => {
      if (hit) matched[i] = true;
    });
  }
  return matched;
}

/**
 * Builds a highlighted excerpt centred on the first matching word. When the text
 * is longer than `maxChars`, it windows around the match instead of clipping the
 * start, so the useful part stays visible; ellipsis flags mark where it was cut.
 */
export function buildSnippet(text: string, words: QueryWord[], maxChars = 100): Snippet {
  const parts = text.split(WORD_BOUNDARY).filter((part) => part.length > 0);
  const matched = findMatches(parts, words);
  const firstMatch = matched.indexOf(true);

  if (text.length <= maxChars || firstMatch === -1) {
    return {
      segments: joinSegments(parts.map((text, i) => ({ text, matched: matched[i]! }))),
      leadingEllipsis: false,
      trailingEllipsis: false,
    };
  }

  const offsets: number[] = [];
  let running = 0;
  for (const part of parts) {
    offsets.push(running);
    running += part.length;
  }

  const matchStart = offsets[firstMatch]!;
  let windowStart = Math.max(0, matchStart - Math.floor(maxChars * 0.35));
  const windowEnd = Math.min(text.length, windowStart + maxChars);
  windowStart = Math.max(0, windowEnd - maxChars);

  const segments: SnippetSegment[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const start = offsets[i]!;
    const end = start + parts[i]!.length;
    if (end <= windowStart || start >= windowEnd) continue;
    segments.push({ text: parts[i]!, matched: matched[i]! });
  }

  return {
    segments: joinSegments(segments),
    leadingEllipsis: windowStart > 0,
    trailingEllipsis: windowEnd < text.length,
  };
}
