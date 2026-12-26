import { describe, expect, it } from 'vitest';
import { isLongQuote, toParagraphs } from '../paragraphs';

const joined = (text: string) =>
  toParagraphs(text).map((segments) => segments.map((segment) => segment.text).join(''));

const CLARK =
  "[on the phone] Duncan, listen, I would love to help you out but where am I gonna find somebody that's pretty, smart and well-informed? Huh? Hold on, hold on. [covers phone's receiver] Erin, do you know anybody that might want... [has realization] Oh my gosh. You love the news, right?";

describe('toParagraphs', () => {
  it('starts a paragraph at each direction that follows a finished sentence', () => {
    expect(joined(CLARK)).toEqual([
      "[on the phone] Duncan, listen, I would love to help you out but where am I gonna find somebody that's pretty, smart and well-informed? Huh? Hold on, hold on.",
      "[covers phone's receiver] Erin, do you know anybody that might want...",
      '[has realization] Oh my gosh. You love the news, right?',
    ]);
  });

  it('marks directions apart from speech', () => {
    expect(toParagraphs('[sighs] Fine.')).toEqual([
      [
        { text: '[sighs]', act: true },
        { text: ' Fine.', act: false },
      ],
    ]);
  });

  it('leaves a short quote whole', () => {
    const text =
      'I am going to call corporate right now. [hangs up] Everybody go and enjoy your Friday.';
    expect(joined(text)).toEqual([text]);
  });

  const filler =
    'This sentence is only here to make the quote long enough to be broken up at all. ';

  it.each([
    ['mid-sentence', `${filler.repeat(3)}He peels out, and I [laugh] ${filler}`],
    ['after a short remark', `[on phone] Hello. [sits] ${filler.repeat(3)}`],
    ['before a short remark', `${filler.repeat(3)}[taps screen] So suck on that.`],
    ['at the very end', `${filler.repeat(3)}[walks out]`],
  ])('does not break %s', (_, text) => {
    expect(joined(text)).toHaveLength(1);
  });

  const SCENE_ACTION = '[Michael sneaks back in the parking lot, and into a back door]';

  it('sets a long closing direction apart, even after a short quote', () => {
    expect(joined(`He was gone. ${SCENE_ACTION}`)).toEqual(['He was gone.', SCENE_ACTION]);
  });

  it.each([
    ['a short closing direction', 'He was gone. [laughs]'],
    ['one that interrupts a sentence', `He was ${SCENE_ACTION}`],
    ['one with nothing said before it', SCENE_ACTION],
    ['one with speech after it', `He was gone. ${SCENE_ACTION} Bye.`],
  ])('keeps %s inline', (_, text) => {
    expect(joined(text)).toEqual([text]);
  });

  it('keeps neighboring directions together', () => {
    const text = `${filler.repeat(2)}[stops] [turns to Jim] ${filler}`;
    expect(joined(text)).toEqual([
      filler.repeat(2).trim(),
      `[stops] [turns to Jim] ${filler}`.trim(),
    ]);
  });

  it('starts a paragraph at each blank line, alongside the breaks at directions', () => {
    expect(joined(`${filler}\n\nNot! ${filler}[sits] ${filler}\n\nNo.`)).toEqual([
      filler.trim(),
      `Not! ${filler}`.trim(),
      `[sits] ${filler}`.trim(),
      'No.',
    ]);
  });

  it('counts a sentence that ends inside quotation marks as finished', () => {
    expect(joined(`${filler.repeat(2)}He said "No." [shrugs] ${filler}`)).toHaveLength(2);
  });
});

describe('isLongQuote', () => {
  it('starts at about four lines on a desktop', () => {
    expect(isLongQuote('a'.repeat(224))).toBe(false);
    expect(isLongQuote('a'.repeat(225))).toBe(true);
  });
});
