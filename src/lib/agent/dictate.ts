import {formatInTimeZone} from 'date-fns-tz';
import {REMINDER_TIMEZONE} from '@/lib/constants';
import {
  PRIORITY_LABELS,
  TASK_PRIORITY,
  type TaskPriority,
} from '@/lib/priority';
import {
  combineIstDateAndTime,
  formatReminderIst,
} from '@/lib/reminder-time';

export type DictatedTaskWarning =
  | 'missing_title'
  | 'missing_ampm'
  | 'skipped_date';

export type DictatedTaskDraft = {
  title: string;
  notes: string;
  priority: TaskPriority;
  reminderDate: string | null;
  reminderTime: string | null;
  warnings: DictatedTaskWarning[];
  ambiguousTime: {hour: number; minute: number} | null;
};

const CREATE_PREFIX =
  /^(?:add|create|new task|remind me to)\b[:\s,-]*/i;

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const MONTH_NAME =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|' +
  'jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|' +
  'nov(?:ember)?|dec(?:ember)?';

const SKIPPED_DATE =
  /\b(?:next week|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/i;

const PRIORITY_PHRASES = [
  /\bpriority\s+(high|medium|low)\b/i,
  /\b(high|medium|low)\s+priority\b/i,
];

const TIME_PATTERNS = [
  /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i,
  /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i,
  /\b([01]?\d|2[0-3]):([0-5]\d)\b/,
];

const DATE_PATTERNS = [
  /\b(today|tomorrow)\b/i,
  /\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
  new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAME})\\b`,
    'i',
  ),
  new RegExp(
    `\\b(${MONTH_NAME})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
    'i',
  ),
];

export function parseDictatedTask(
  sentence: string,
  now: Date,
): DictatedTaskDraft | null {
  const message = stripSpeechFillers(
    normalizeSpokenTime(sentence.trim().replace(/\s+/g, ' ')),
  );
  const prefix = message.match(CREATE_PREFIX);
  if (!prefix) {
    return null;
  }

  let working = message.slice(prefix[0].length);
  const labeled = takeLabeledReminder(working);
  working = labeled.rest;
  const skipped = blankAll(working, SKIPPED_DATE);
  working = skipped.text;

  let priority: TaskPriority = TASK_PRIORITY.MEDIUM;
  const priorityMatch = earliest(working, PRIORITY_PHRASES);
  if (priorityMatch?.[1]) {
    priority = wordToPriority(priorityMatch[1]);
    working = blankMatch(working, priorityMatch);
  }
  const trailing = working.match(
    /\b(high|medium|low)\b(?=\s*[,.!]?\s*$)/i,
  );
  if (trailing?.[1]) {
    priority = wordToPriority(trailing[1]);
    working = blankMatch(working, trailing);
  }

  let reminderTime: string | null = labeled.reminderTime;
  let ambiguousTime: DictatedTaskDraft['ambiguousTime'] =
    labeled.ambiguousTime;
  const timeMatch = labeled.timeClause
    ? null
    : earliest(working, TIME_PATTERNS);
  if (timeMatch) {
    const clock = parseClock(timeMatch[1], timeMatch[2], timeMatch[3]);
    if (clock?.kind === 'set') {
      reminderTime = clock.time;
    } else if (clock?.kind === 'ambiguous') {
      ambiguousTime = {hour: clock.hour, minute: clock.minute};
    }
    working = blankMatch(working, timeMatch);
  }

  const ist = istNow(now);
  const compareTime = reminderTime ?? (ambiguousTime ? '23:59' : '09:30');
  let reminderDate: string | null = null;
  let dateSkipped = skipped.count > 0 || labeled.dateSkipped;
  const dateMatch = labeled.dateClause
    ? earliest(labeled.dateClause, DATE_PATTERNS)
    : earliest(working, DATE_PATTERNS);
  if (dateMatch) {
    const resolved = resolveDateMatch(
      dateMatch,
      ist.date,
      compareTime,
      ist.time,
    );
    if (resolved) {
      reminderDate = resolved;
    } else {
      dateSkipped = true;
    }
    if (!labeled.dateClause) {
      working = blankMatch(working, dateMatch);
    }
  }

  if (reminderDate && !reminderTime && !ambiguousTime) {
    reminderTime = '09:30';
  }

  const reminded = blankAll(working, /\bremind me\b/i);
  working = stripScheduleGlue(
    reminded.text,
    Boolean(reminderDate || reminderTime || ambiguousTime),
  );

  const notesMatch = working.match(/\bnotes?\b/i);
  let title = working;
  let notes = '';
  if (notesMatch && notesMatch.index !== undefined) {
    title = working.slice(0, notesMatch.index);
    notes = working.slice(notesMatch.index + notesMatch[0].length);
  }

  title = polishTitle(cleanPhrase(title));
  notes = cleanPhrase(notes);

  const warnings: DictatedTaskWarning[] = [];
  if (!title) {
    warnings.push('missing_title');
  }
  if (ambiguousTime) {
    warnings.push('missing_ampm');
  }
  if (dateSkipped) {
    warnings.push('skipped_date');
  }

  return {
    title,
    notes,
    priority,
    reminderDate,
    reminderTime,
    warnings,
    ambiguousTime,
  };
}

export type SpeechCommand = 'stop' | 'submit';

const SPEECH_COMMAND =
  /^(?:([\s\S]*?)\s+)?(add to to do|add to to-do|add to todo|submit|stop)[.!?]*$/i;

/** A command at the end of a take. "stop" in the middle stays part of the title. */
export function splitSpeechCommand(text: string): {
  body: string;
  command: SpeechCommand | null;
} {
  const trimmed = text.trim();
  const match = trimmed.match(SPEECH_COMMAND);
  if (!match) {
    return {body: trimmed, command: null};
  }
  const phrase = match[2].toLowerCase();
  const command: SpeechCommand = phrase === 'stop' ? 'stop' : 'submit';
  return {body: (match[1] ?? '').trim(), command};
}

/** Add-form speech can omit the "add" prefix. The agent still requires it. */
export function parseTaskFormDictation(
  sentence: string,
  now: Date,
): DictatedTaskDraft | null {
  const message = sentence.trim().replace(/\s+/g, ' ');
  if (!message) {
    return null;
  }
  return (
    parseDictatedTask(message, now) ??
    parseDictatedTask(`add ${message}`, now)
  );
}

export type SpokenSchedule = {
  reminderDate: string | null;
  reminderTime: string | null;
  ambiguousTime: {hour: number; minute: number} | null;
  warnings: Array<'missing_ampm' | 'skipped_date'>;
  recognized: boolean;
};

/** Clock and calendar words from a move or reschedule phrase. */
export function parseSpokenSchedule(
  phrase: string,
  now: Date,
): SpokenSchedule {
  const source = prepareSpeech(phrase);
  const skipped = blankAll(source, SKIPPED_DATE);
  let working = skipped.text;
  let reminderTime: string | null = null;
  let ambiguousTime: SpokenSchedule['ambiguousTime'] = null;
  const timeMatch = earliest(working, TIME_PATTERNS);
  if (timeMatch) {
    const clock = parseClock(timeMatch[1], timeMatch[2], timeMatch[3]);
    if (clock?.kind === 'set') {
      reminderTime = clock.time;
    } else if (clock?.kind === 'ambiguous') {
      ambiguousTime = {hour: clock.hour, minute: clock.minute};
    }
    working = blankMatch(working, timeMatch);
  }

  const ist = istNow(now);
  const compareTime = reminderTime ?? (ambiguousTime ? '23:59' : '09:30');
  let reminderDate: string | null = null;
  let dateSkipped = skipped.count > 0;
  const dateMatch = earliest(working, DATE_PATTERNS);
  if (dateMatch) {
    const resolved = resolveDateMatch(
      dateMatch,
      ist.date,
      compareTime,
      ist.time,
    );
    if (resolved) {
      reminderDate = resolved;
    } else {
      dateSkipped = true;
    }
  }

  const warnings: SpokenSchedule['warnings'] = [];
  if (ambiguousTime) {
    warnings.push('missing_ampm');
  }
  if (dateSkipped) {
    warnings.push('skipped_date');
  }

  const hasClock = Boolean(reminderTime || ambiguousTime);
  if (!reminderDate && !hasClock) {
    return {
      reminderDate: null,
      reminderTime: null,
      ambiguousTime: null,
      warnings,
      recognized: dateSkipped,
    };
  }
  if (reminderDate && !reminderTime && !ambiguousTime) {
    reminderTime = '09:30';
  }
  if (!reminderDate && reminderTime) {
    reminderDate =
      reminderTime > ist.time ? ist.date : addDays(ist.date, 1);
  }

  return {
    reminderDate,
    reminderTime,
    ambiguousTime,
    warnings,
    recognized: true,
  };
}

/** Fill in am/pm. A time with no spoken date rolls to tomorrow if it has passed. */
export function resolveAmbiguousSchedule(
  date: string | null,
  time: {hour: number; minute: number},
  ampm: 'am' | 'pm',
  now: Date,
): {reminderDate: string; reminderTime: string} {
  const reminderTime = reminderTimeFromAmbiguous(time, ampm);
  if (date) {
    return {reminderDate: date, reminderTime};
  }
  const ist = istNow(now);
  const reminderDate =
    reminderTime > ist.time ? ist.date : addDays(ist.date, 1);
  return {reminderDate, reminderTime};
}

export function prepareSpeech(sentence: string): string {
  return stripSpeechFillers(
    normalizeSpokenTime(sentence.trim().replace(/\s+/g, ' ')),
  );
}

export function formatDictatedTaskReply(draft: DictatedTaskDraft): string {
  const lines = [
    'Here is the card I heard. Nothing is saved yet.',
    `Title: ${draft.title || '(missing)'}`,
    `Notes: ${draft.notes || 'none'}`,
    `Priority: ${PRIORITY_LABELS[draft.priority]}`,
    `Reminder: ${reminderLine(draft)}`,
  ];
  if (draft.warnings.includes('missing_title')) {
    lines.push('Add a title before saving.');
  }
  if (draft.warnings.includes('missing_ampm')) {
    lines.push('Choose am or pm to set the reminder.');
  }
  if (draft.warnings.includes('skipped_date')) {
    lines.push('I skipped a date I could not read.');
  }
  return lines.join('\n');
}

function reminderLine(draft: DictatedTaskDraft): string {
  if (draft.reminderDate && draft.reminderTime) {
    return formatReminderIst(
      combineIstDateAndTime(draft.reminderDate, draft.reminderTime),
    );
  }
  if (draft.warnings.includes('missing_ampm')) {
    return 'Choose am or pm';
  }
  return 'No reminder';
}

const TIME_LABEL =
  /(?:\b(?:with|and)\s+the\s+)?\b(?:reminder\s+)?time\s+(?:as|is)\s+(.+)$/i;

const DATE_LABEL =
  /(?:\b(?:with|and)\s+the\s+)?\b(?:reminder\s+)?date\s+(?:as|is)\s+(.+?)(?=\s+(?:(?:with|and)\s+the\s+)?(?:reminder\s+)?time\s+(?:as|is)\b|$)/i;

function takeLabeledReminder(source: string): {
  rest: string;
  dateClause: string | null;
  timeClause: string | null;
  reminderTime: string | null;
  ambiguousTime: DictatedTaskDraft['ambiguousTime'];
  dateSkipped: boolean;
} {
  let rest = source;
  let dateClause: string | null = null;
  let timeClause: string | null = null;
  const timeLabel = rest.match(TIME_LABEL);
  if (timeLabel?.index !== undefined) {
    timeClause = timeLabel[1].trim();
    rest = rest.slice(0, timeLabel.index);
  }
  const dateLabel = rest.match(DATE_LABEL);
  if (dateLabel?.index !== undefined) {
    dateClause = dateLabel[1].trim();
    rest = rest.slice(0, dateLabel.index);
  }
  const clock = timeClause ? parseTimeClause(timeClause) : null;
  return {
    rest,
    dateClause,
    timeClause,
    reminderTime: clock?.kind === 'set' ? clock.time : null,
    ambiguousTime:
      clock?.kind === 'ambiguous'
        ? {hour: clock.hour, minute: clock.minute}
        : null,
    dateSkipped: Boolean(dateClause) && !earliest(dateClause ?? '', DATE_PATTERNS),
  };
}

function parseTimeClause(
  clause: string,
):
  | {kind: 'set'; time: string}
  | {kind: 'ambiguous'; hour: number; minute: number}
  | null {
  let text = clause.trim().toLowerCase();
  if (SPOKEN_HOURS[text]) {
    text = SPOKEN_HOURS[text];
  }
  const match = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) {
    return null;
  }
  return parseClock(match[1], match[2], match[3]);
}

function wordToPriority(word: string): TaskPriority {
  const value = word.toLowerCase();
  if (value === 'high') {
    return TASK_PRIORITY.HIGH;
  }
  if (value === 'low') {
    return TASK_PRIORITY.LOW;
  }
  return TASK_PRIORITY.MEDIUM;
}

function istNow(now: Date): {date: string; time: string} {
  return {
    date: formatInTimeZone(now, REMINDER_TIMEZONE, 'yyyy-MM-dd'),
    time: formatInTimeZone(now, REMINDER_TIMEZONE, 'HH:mm'),
  };
}

function parseClock(
  hourRaw: string | undefined,
  minuteRaw: string | undefined,
  ampmRaw: string | undefined,
):
  | {kind: 'set'; time: string}
  | {kind: 'ambiguous'; hour: number; minute: number}
  | null {
  if (!hourRaw) {
    return null;
  }
  const hour = Number(hourRaw);
  const minute = minuteRaw ? Number(minuteRaw) : 0;
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }
  const ampm = ampmRaw?.toLowerCase();
  if (ampm === 'am' || ampm === 'pm') {
    if (hour < 1 || hour > 12) {
      return null;
    }
    return {kind: 'set', time: toTwelveHour(hour, minute, ampm)};
  }
  if (hour >= 13 || (hour === 0 && minuteRaw !== undefined)) {
    return {kind: 'set', time: formatHm(hour, minute)};
  }
  if (hour < 1 || hour > 12) {
    return null;
  }
  return {kind: 'ambiguous', hour, minute};
}

export function reminderTimeFromAmbiguous(
  time: {hour: number; minute: number},
  ampm: 'am' | 'pm',
): string {
  return toTwelveHour(time.hour, time.minute, ampm);
}

function toTwelveHour(
  hour: number,
  minute: number,
  ampm: 'am' | 'pm',
): string {
  let normalized = hour % 12;
  if (ampm === 'pm') {
    normalized += 12;
  }
  return formatHm(normalized, minute);
}

function formatHm(hour: number, minute: number): string {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${hh}:${mm}`;
}

function resolveDateMatch(
  match: RegExpMatchArray,
  today: string,
  timeHm: string,
  nowHm: string,
): string | null {
  const first = match[1]?.toLowerCase() ?? '';
  const second = match[2];
  if (!second && first === 'today') {
    return today;
  }
  if (!second && first === 'tomorrow') {
    return addDays(today, 1);
  }
  if (!second && WEEKDAYS[first] !== undefined) {
    return nextWeekday(today, WEEKDAYS[first], timeHm, nowHm);
  }
  const dayThenMonth = MONTHS[second?.toLowerCase() ?? ''];
  if (dayThenMonth && /^\d/.test(first)) {
    return rollMonthDay(dayThenMonth, Number(first), today, timeHm, nowHm);
  }
  const monthThenDay = MONTHS[first];
  if (monthThenDay && second && /^\d/.test(second)) {
    return rollMonthDay(monthThenDay, Number(second), today, timeHm, nowHm);
  }
  return null;
}

function rollMonthDay(
  month: number,
  day: number,
  today: string,
  timeHm: string,
  nowHm: string,
): string | null {
  const year = Number(today.slice(0, 4));
  let iso = isoDate(year, month, day);
  if (!iso) {
    return null;
  }
  if (iso < today || (iso === today && timeHm <= nowHm)) {
    iso = isoDate(year + 1, month, day);
  }
  return iso;
}

function nextWeekday(
  today: string,
  target: number,
  timeHm: string,
  nowHm: string,
): string {
  const todayDow = weekdayOf(today);
  let delta = (target - todayDow + 7) % 7;
  if (delta === 0 && timeHm <= nowHm) {
    delta = 7;
  }
  return addDays(today, delta);
}

function weekdayOf(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function isoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc.toISOString().slice(0, 10);
}

const SPOKEN_HOURS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
};

function stripSpeechFillers(sentence: string): string {
  return sentence
    .replace(/\b(?:uh+|um+|er+|erm|ah+|hmm+|hm|mm+|mhm)\b[,.]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSpokenTime(sentence: string): string {
  const hourWord = Object.keys(SPOKEN_HOURS).join('|');
  const withDigits = sentence.replace(
    new RegExp(
      `\\b(${hourWord})\\b(?=\\s*(?:a\\s*\\.?\\s*m|p\\s*\\.?\\s*m|am|pm)\\b)`,
      'gi',
    ),
    (word) => SPOKEN_HOURS[word.toLowerCase()] ?? word,
  );
  return withDigits
    .replace(/\ba\s*\.?\s*m\b\.?/gi, 'am')
    .replace(/\bp\s*\.?\s*m\b\.?/gi, 'pm')
    .replace(/\b(\d{1,2}(?::\d{2})?)(am|pm)\b/gi, '$1 $2');
}

const SCHEDULE_GLUE =
  /\b(?:please\s+)?(?:schedule|reschedule|set|put)\s+(?:it|this|that)\s*(?:for|on|at|to|by)?\b/gi;

function stripScheduleGlue(source: string, hasReminder: boolean): string {
  let text = blankAll(source, SCHEDULE_GLUE).text;
  if (!hasReminder) {
    return text;
  }
  text = blankAll(text, /\b(?:due|reminder)\b/gi).text;
  return text.replace(/(?:^|\s)(?:for|on|at|by)(?=\s*$)/i, ' ');
}

export function polishTitle(title: string): string {
  const named = title.replace(/\b(?:prayera|priora|para)\b/gi, 'Priora');
  if (!named) {
    return named;
  }
  return named.charAt(0).toUpperCase() + named.slice(1);
}

function cleanPhrase(value: string): string {
  const collapsed = value.replace(/\s+/g, ' ').trim();
  const withoutOn = collapsed
    .replace(/^(?:on)\b[\s,.]*/i, '')
    .replace(/[\s,.]*\bon$/i, '');
  return withoutOn
    .replace(/^[\s,.;:!?\-]+|[\s,.;:!?\-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function blankMatch(source: string, match: RegExpMatchArray): string {
  const start = match.index ?? 0;
  return blankRange(source, start, start + match[0].length);
}

function blankAll(
  source: string,
  pattern: RegExp,
): {text: string; count: number} {
  const flags = pattern.flags.includes('g')
    ? pattern.flags
    : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  let text = source;
  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    if (!match[0]) {
      re.lastIndex += 1;
      continue;
    }
    count += 1;
    text = blankRange(text, match.index, match.index + match[0].length);
    re.lastIndex = match.index + match[0].length;
  }
  return {text, count};
}

function blankRange(source: string, start: number, end: number): string {
  return (
    source.slice(0, start) + ' '.repeat(end - start) + source.slice(end)
  );
}

function earliest(
  source: string,
  patterns: RegExp[],
): RegExpMatchArray | null {
  let best: RegExpMatchArray | null = null;
  for (const pattern of patterns) {
    const match = findFirst(source, pattern);
    if (!match || match.index === undefined) {
      continue;
    }
    if (!best || match.index < (best.index ?? 0)) {
      best = match;
    }
  }
  return best;
}

function findFirst(source: string, pattern: RegExp): RegExpMatchArray | null {
  const flags = pattern.flags.includes('g')
    ? pattern.flags
    : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    if (match[0].trim()) {
      return match;
    }
    if (match[0].length === 0) {
      re.lastIndex += 1;
    }
  }
  return null;
}
