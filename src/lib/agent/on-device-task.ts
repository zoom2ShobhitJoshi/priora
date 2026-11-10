import {formatInTimeZone} from 'date-fns-tz';
import {REMINDER_TIMEZONE} from '@/lib/constants';
import {polishTitle, type DictatedTaskDraft} from '@/lib/agent/dictate';
import {TASK_PRIORITY, type TaskPriority} from '@/lib/priority';

const MODEL_WAIT_MS = 12_000;

const LEFTOVER =
  /\b(?:schedule it for|aah+|uh+|um+|er+|erm|hmm+)\b/i;

export type OnDeviceSession = {
  prompt: (text: string) => Promise<string>;
  destroy?: () => void;
};

export type OnDeviceLanguageModel = {
  availability: () => Promise<string>;
  create: () => Promise<OnDeviceSession>;
};

export function onDeviceTaskPrompt(sentence: string, now: Date): string {
  const day = formatInTimeZone(now, REMINDER_TIMEZONE, 'yyyy-MM-dd');
  const label = formatInTimeZone(now, REMINDER_TIMEZONE, 'EEEE d MMMM yyyy');
  return [
    `Today is ${label} (${day}) in ${REMINDER_TIMEZONE}.`,
    'Turn this spoken sentence into one Priora task.',
    'Para, Prayera, and Priora all mean Priora.',
    'Drop fillers such as uh, um, aah, er, and hmm.',
    'Keep scheduling words like "schedule it for" out of the title.',
    'Priority is HIGH, MEDIUM, or LOW. Unstated priority is MEDIUM.',
    'A date with no clock time is 09:30.',
    'If an hour has no am or pm, set reminderTime to null,',
    'needsAmpm to true, and give that hour and minute.',
    'If there is no reminder, use null for the date, time, hour,',
    'and minute, and set needsAmpm to false.',
    'Do not invent a date or time that was not spoken.',
    'Reply with JSON only:',
    '{"title":"","notes":"","priority":"MEDIUM","reminderDate":null,',
    '"reminderTime":null,"needsAmpm":false,"hour":null,"minute":null}',
    '',
    `Sentence: ${sentence.trim()}`,
  ].join('\n');
}

export function parseOnDeviceTaskReply(
  reply: string,
): DictatedTaskDraft | null {
  const raw = readJson(reply);
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const title = polishTitle(stringField(record.title));
  if (!title || LEFTOVER.test(title)) {
    return null;
  }
  const priority = priorityField(record.priority);
  if (!priority) {
    return null;
  }
  const reminderDate = nullableString(record.reminderDate);
  if (reminderDate !== null && !isIsoDate(reminderDate)) {
    return null;
  }
  const needsAmpm = record.needsAmpm === true;
  const reminderTime = nullableString(record.reminderTime);
  if (reminderTime !== null && !isHm(reminderTime)) {
    return null;
  }
  const notes = stringField(record.notes);
  if (needsAmpm && reminderTime === null) {
    const hour = numberField(record.hour);
    const minute = numberField(record.minute) ?? 0;
    if (hour === null || hour < 1 || hour > 12 || minute < 0 || minute > 59) {
      return null;
    }
    return {
      title,
      notes,
      priority,
      reminderDate,
      reminderTime: null,
      warnings: ['missing_ampm'],
      ambiguousTime: {hour, minute},
    };
  }
  return {
    title,
    notes,
    priority,
    reminderDate,
    reminderTime: reminderDate && !reminderTime ? '09:30' : reminderTime,
    warnings: [],
    ambiguousTime: null,
  };
}

export async function cleanWithOnDeviceModel(
  sentence: string,
  now: Date,
  client: OnDeviceLanguageModel | null,
  waitMs = MODEL_WAIT_MS,
): Promise<DictatedTaskDraft | null> {
  const text = sentence.trim();
  if (!text || !client) {
    return null;
  }
  try {
    return await withTimeout(askModel(client, text, now), waitMs);
  } catch {
    return null;
  }
}

export function browserLanguageModel(): OnDeviceLanguageModel | null {
  const candidate = (globalThis as {LanguageModel?: OnDeviceLanguageModel})
    .LanguageModel;
  if (
    !candidate ||
    typeof candidate.availability !== 'function' ||
    typeof candidate.create !== 'function'
  ) {
    return null;
  }
  return candidate;
}

async function askModel(
  client: OnDeviceLanguageModel,
  sentence: string,
  now: Date,
): Promise<DictatedTaskDraft | null> {
  const availability = await client.availability();
  if (availability !== 'available') {
    return null;
  }
  const session = await client.create();
  try {
    const reply = await session.prompt(onDeviceTaskPrompt(sentence, now));
    return parseOnDeviceTaskReply(reply);
  } finally {
    session.destroy?.();
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('on-device model timed out')),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

function readJson(reply: string): unknown {
  const trimmed = reply.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced?.[1] ?? trimmed;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return typeof value === 'string' ? value.trim() : null;
}

function numberField(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return null;
  }
  return value;
}

function priorityField(value: unknown): TaskPriority | null {
  if (value === undefined || value === null || value === '') {
    return TASK_PRIORITY.MEDIUM;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const priority = value.trim().toUpperCase();
  if (
    priority === TASK_PRIORITY.HIGH ||
    priority === TASK_PRIORITY.MEDIUM ||
    priority === TASK_PRIORITY.LOW
  ) {
    return priority;
  }
  return null;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function isHm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
