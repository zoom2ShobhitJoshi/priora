import {polishTitle} from '@/lib/agent/dictate';

export type TitleEdit =
  | {kind: 'edited'; title: string}
  /** It sounded like a fix, but the words to fix are not in the title. */
  | {kind: 'not-found'; target: string}
  /** Not a fix, so the whole sentence is a new title. */
  | {kind: 'new-title'; title: string};

type Span = {start: number; end: number};

const MARKS: Record<string, string> = {
  'question mark': '?',
  'exclamation mark': '!',
  'full stop': '.',
  period: '.',
  comma: ',',
  hyphen: '-',
  dash: '-',
};

const END = String.raw`(?:at|to|in|on) the (end|start|beginning|front)`;

/** Apply a spoken fix such as "change Monday to Friday" to a title. */
export function editTitleBySpeech(title: string, spoken: string): TitleEdit {
  const said = spoken
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .replace(/^(?:please|can you|could you|just)\s+/i, '')
    .replace(/\s+(?:please|(?:in|from|of) the title)$/i, '');

  return (
    replaceWords(title, said) ??
    removeWords(title, said) ??
    addWords(title, said) ?? {kind: 'new-title', title: polishTitle(said)}
  );
}

function replaceWords(title: string, said: string): TitleEdit | null {
  let match = said.match(/^(.+?) instead of (.+)$/i);
  if (match) {
    const next = match[1].replace(/^(?:it should be|it's|use|put|say)\s+/i, '');
    return swap(title, [[match[2], next]]);
  }
  match = said.match(/^(?:it should be|it's|it is) (.+?),? not (.+)$/i);
  if (match) {
    return swap(title, [[match[2], match[1]]]);
  }
  match = said.match(/^spell (.+?) (?:as|like|with) (.+)$/i);
  if (match) {
    return swap(title, [[match[1], match[2]]]);
  }
  if (/^(?:change|replace|correct|fix) /i.test(said)) {
    const rest = said.replace(/^\S+ /, '');
    // "to" can be part of either side, so try every place to split.
    const pairs = [...rest.matchAll(/ (?:to|with|by|into) /gi)].map(
      (split): [string, string] => [
        rest.slice(0, split.index),
        rest.slice(split.index + split[0].length),
      ],
    );
    return pairs.length > 0 ? swap(title, pairs) : null;
  }
  match = said.match(/^(.+?) should be (.+)$/i);
  if (match && findWords(title, bare(match[1]))) {
    return swap(title, [[match[1], match[2]]]);
  }
  return null;
}

function swap(title: string, pairs: [string, string][]): TitleEdit {
  // The longest exact match wins, then the closest-sounding one.
  const byLength = [...pairs].reverse();
  for (const find of [findExact, findWords]) {
    for (const [from, to] of byLength) {
      const span = find(title, bare(from));
      if (span) {
        return put(title, span, matchCase(title, span, joinSpelling(bare(to))));
      }
    }
  }
  return {kind: 'not-found', target: bare(pairs[0][0])};
}

function removeWords(title: string, said: string): TitleEdit | null {
  const match = said.match(/^(?:remove|delete|take out) (.+)$/i);
  if (!match) {
    return null;
  }
  const words = wordSpans(title);
  const edge = match[1].match(/^the (first|last) word$/i);
  if (edge && words.length > 1) {
    const span = words.at(edge[1].toLowerCase() === 'last' ? -1 : 0)!;
    return put(title, span, '');
  }
  const letter = match[1].match(
    /^(?:the |an? )?(?:letter |extra )?([a-z]) (?:from|in) (.+)$/i,
  );
  if (letter) {
    const span = findWords(title, bare(letter[2]));
    if (!span) {
      return {kind: 'not-found', target: bare(letter[2])};
    }
    const word = title.slice(span.start, span.end);
    const at = word.toLowerCase().lastIndexOf(letter[1].toLowerCase());
    if (at < 0) {
      return {kind: 'not-found', target: letter[1]};
    }
    return put(title, span, word.slice(0, at) + word.slice(at + 1));
  }
  const target = bare(match[1]);
  const span = findWords(title, target);
  return span ? put(title, span, '') : {kind: 'not-found', target};
}

function addWords(title: string, said: string): TitleEdit | null {
  let match = said.match(
    new RegExp(
      `^(.+?) (?:is missing|needs) (?:the letter |an? )([a-z])(?: ${END})?$`,
      'i',
    ),
  );
  if (match) {
    const span = findWords(title, bare(match[1]));
    return span
      ? attach(title, span, match[2], match[3])
      : {kind: 'not-found', target: bare(match[1])};
  }

  match = said.match(/^(?:add|insert|put) (.+)$/i);
  if (!match) {
    return null;
  }
  const rest = match[1];

  // "the letter a after r in prior"
  match = rest.match(
    /^(?:the letter |an? )?([a-z]) (after|before) (?:the letter |the )?([a-z]) in (.+)$/i,
  );
  if (match) {
    const span = findWords(title, bare(match[4]));
    if (!span) {
      return {kind: 'not-found', target: bare(match[4])};
    }
    const word = title.slice(span.start, span.end);
    const at = word.toLowerCase().lastIndexOf(match[3].toLowerCase());
    if (at < 0) {
      return {kind: 'not-found', target: match[3]};
    }
    const cut = match[2].toLowerCase() === 'after' ? at + 1 : at;
    return put(
      title,
      span,
      word.slice(0, cut) + match[1].toLowerCase() + word.slice(cut),
    );
  }

  match = rest.match(new RegExp(`^(.+?) ${END}(?: of (.+))?$`, 'i'));
  if (match) {
    const span = match[3] ? findWords(title, bare(match[3])) : whole(title);
    return span
      ? attach(title, span, match[1], match[2])
      : {kind: 'not-found', target: bare(match[3])};
  }

  match = rest.match(/^(.+) (after|before) (.+)$/i);
  if (match) {
    const span = findWords(title, bare(match[3]));
    if (!span) {
      return {kind: 'not-found', target: bare(match[3])};
    }
    return attach(
      title,
      span,
      match[1],
      match[2].toLowerCase() === 'after' ? 'end' : 'start',
    );
  }

  match = rest.match(/^((?:the letter |an? )?[a-z]) (?:to|in) (.+)$/i);
  if (match) {
    const span = findWords(title, bare(match[2]));
    return span
      ? attach(title, span, match[1], 'end')
      : {kind: 'not-found', target: bare(match[2])};
  }
  return attach(title, whole(title), rest, 'end');
}

/** Letters and punctuation join the word. Anything else gets a space. */
function attach(
  title: string,
  span: Span,
  spoken: string,
  side: string | undefined,
): TitleEdit {
  const old = title.slice(span.start, span.end);
  const piece = spoken.trim().replace(/^(?:the letter|an?|the) (?=\S)/i, '');
  const mark = MARKS[piece.toLowerCase()];
  const letter = /^[a-z]$/i.test(piece) ? piece.toLowerCase() : undefined;
  const text = mark ?? letter ?? joinSpelling(bare(spoken));
  const gap = mark || letter ? '' : ' ';
  const atStart = side !== undefined && !/^end$/i.test(side);
  return put(title, span, atStart ? text + gap + old : old + gap + text);
}

function put(title: string, span: Span, text: string): TitleEdit {
  const joined = (title.slice(0, span.start) + text + title.slice(span.end))
    .replace(/\s+/g, ' ')
    .replace(/ ([,.!?])/g, '$1')
    .trim();
  return {kind: 'edited', title: polishTitle(joined)};
}

function whole(title: string): Span {
  return {start: 0, end: title.length};
}

function bare(phrase: string): string {
  return phrase
    .trim()
    .replace(/^(?:the )?(?:word|words|spelling of) /i, '')
    .replace(/^["“'](.*)["”']$/, '$1')
    .trim();
}

/** "p r i o r a" and "P-R-I-O-R-A" become one word. */
function joinSpelling(text: string): string {
  return text.replace(/\b[a-z](?:[ -][a-z]\b){1,}/gi, (letters) =>
    letters.replace(/[ -]/g, '').toLowerCase(),
  );
}

function matchCase(title: string, span: Span, text: string): string {
  return /^\p{Lu}/u.test(title.slice(span.start, span.end))
    ? text.charAt(0).toUpperCase() + text.slice(1)
    : text;
}

/** Each word's place in the title, without punctuation around it. */
function wordSpans(title: string): Span[] {
  return [...title.matchAll(/[\p{L}\p{M}\p{N}](?:\S*[\p{L}\p{M}\p{N}])?/gu)].map(
    (match) => ({start: match.index, end: match.index + match[0].length}),
  );
}

function windows(title: string, size: number): Span[] {
  const words = wordSpans(title);
  if (size < 1) {
    return [];
  }
  return words
    .slice(0, Math.max(0, words.length - size + 1))
    .map((word, index) => ({
      start: word.start,
      end: words[index + size - 1].end,
    }));
}

function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findExact(title: string, phrase: string): Span | null {
  const target = plain(phrase);
  if (!target) {
    return null;
  }
  return (
    windows(title, wordSpans(phrase).length).find(
      (span) => plain(title.slice(span.start, span.end)) === target,
    ) ?? null
  );
}

/** Exact words first, then the closest ones, since speech is often misheard. */
function findWords(title: string, phrase: string): Span | null {
  const exact = findExact(title, phrase);
  if (exact) {
    return exact;
  }
  const target = plain(phrase).replace(/ /g, '');
  if (target.length < 4) {
    return null;
  }
  const size = wordSpans(phrase).length;
  let best: Span | null = null;
  let bestScore = 0.34;
  for (const count of [size, size - 1, size + 1]) {
    for (const span of windows(title, count)) {
      const words = plain(title.slice(span.start, span.end)).replace(/ /g, '');
      const score =
        editDistance(words, target) / Math.max(words.length, target.length);
      if (score < bestScore) {
        best = span;
        bestScore = score;
      }
    }
  }
  return best;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({length: b.length + 1}, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}
