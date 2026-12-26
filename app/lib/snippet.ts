import { encodeSearchTerms } from '@/composables/useQuoteSearch';

export interface SnippetSegment {
  text: string;
  matched: boolean;
}

export interface Snippet {
  segments: SnippetSegment[];
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
}

const WORD_BOUNDARY = /([^\p{L}\p{N}']+)/u;
const IS_WORD = /[\p{L}\p{N}']/u;

/**
 * Builds a highlighted excerpt centred on the first matching word. When the text
 * is longer than `maxChars`, it windows around the match instead of clipping the
 * start, so the useful part stays visible; ellipsis flags mark where it was cut.
 */
export function buildSnippet(text: string, terms: string[], maxChars = 100): Snippet {
  const parts = text.split(WORD_BOUNDARY).filter((part) => part.length > 0);
  // The index matches a term against the start of each word, never the other way around.
  const matches = (token: string) => terms.some((term) => token.startsWith(term));
  const isMatch = (part: string) => IS_WORD.test(part) && encodeSearchTerms(part).some(matches);

  const matched = terms.length > 0 ? parts.map(isMatch) : parts.map(() => false);
  const firstMatch = matched.indexOf(true);

  if (text.length <= maxChars || firstMatch === -1) {
    return {
      segments: parts.map((text, i) => ({ text, matched: matched[i]! })),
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
    segments,
    leadingEllipsis: windowStart > 0,
    trailingEllipsis: windowEnd < text.length,
  };
}
