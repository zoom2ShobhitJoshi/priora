import {formatInTimeZone} from 'date-fns-tz';
import type {DictatedTaskDraft} from '@/lib/agent/dictate';
import {
  onDeviceTaskPrompt,
  parseOnDeviceTaskReply,
} from '@/lib/agent/on-device-task';
import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import type {Clock} from '@/lib/time-zone';

/** Cheapest text model this key can call. 2.5 Flash-Lite is closed to new keys. */
export const GEMINI_TASK_MODEL = 'gemini-3.1-flash-lite';

const MODEL_WAIT_MS = 8_000;
const MAX_OUTPUT_TOKENS = 192;

type GeminiPart = {text?: string; thought?: boolean};

export type SpeechCard = {
  id: string;
  title: string;
  status: string;
};

export type GeminiTurn =
  | {action: 'create'; draft: DictatedTaskDraft}
  | {action: 'move'; query: string; status: TaskStatus; taskId?: string}
  | {
      action: 'reschedule';
      query: string;
      taskId?: string;
      reminderDate: string | null;
      reminderTime: string | null;
      ambiguousTime: {hour: number; minute: number} | null;
      warnings: Array<'missing_ampm' | 'skipped_date'>;
    };

const CARD_LIMIT = 60;

export function geminiTaskPrompt(
  sentence: string,
  clock: Clock,
  cards: SpeechCard[] = [],
): string {
  if (cards.length === 0) {
    return [
      onDeviceTaskPrompt(sentence, clock),
      'action is create, move, or reschedule.',
      'move: an existing card changes column.',
      'status is TODO, IN_PROGRESS, COMPLETED, or NOT_REQUIRED.',
      'Not required means the card is not required.',
      'reschedule: an existing card gets a new reminder.',
      'create: a new task. Use create only when they are not naming a card to change.',
      'query is the card title for move and reschedule, otherwise null.',
      'Reply with this JSON shape:',
      '{"action":"create","title":"","notes":"","priority":"MEDIUM",',
      '"reminderDate":null,"reminderTime":null,"needsAmpm":false,',
      '"hour":null,"minute":null,"query":null,"status":null}',
    ].join('\n');
  }
  const {now, zone} = clock;
  const day = formatInTimeZone(now, zone, 'yyyy-MM-dd');
  const label = formatInTimeZone(now, zone, 'EEEE d MMMM yyyy');
  const list = cards
    .slice(0, CARD_LIMIT)
    .map((card) => {
      const title = card.title.replace(/[\n|]/g, ' ').trim();
      return `${card.id} | ${card.status} | ${title}`;
    })
    .join('\n');
  return [
    `Today is ${label} (${day}) in ${zone}.`,
    'The person is talking about their own task cards.',
    'Read the sentence naturally. It may be casual or slightly misheard.',
    'Cards, one per line, as id | status | title:',
    list,
    'If they mean one of these cards, action is move or reschedule.',
    'Copy that card id into taskId. Never invent an id.',
    'NOT_REQUIRED when they do not need it, it is not required,',
    'they want it dropped, forgotten, or cancelled.',
    'COMPLETED when it is done. IN_PROGRESS when they are doing it.',
    'TODO when it should go back to todo.',
    'reschedule when an existing card gets a new reminder.',
    'A date with no clock time is 09:30. An hour with no am or pm',
    'sets reminderTime null, needsAmpm true, and that hour and minute.',
    'create only for a new task that is not one of these cards.',
    'Reply with JSON only:',
    '{"action":"move","taskId":"","status":"NOT_REQUIRED","query":null,',
    '"title":"","notes":"","priority":"MEDIUM","reminderDate":null,',
    '"reminderTime":null,"needsAmpm":false,"hour":null,"minute":null}',
    '',
    `Sentence: ${sentence.trim()}`,
  ].join('\n');
}

export function parseGeminiTurn(reply: string): GeminiTurn | null {
  const raw = readJsonObject(reply);
  if (!raw) {
    return null;
  }
  const action = stringField(raw.action).toLowerCase();
  if (action === 'move') {
    const query = cardQuery(raw.query);
    const status = statusField(raw.status);
    const taskId = stringField(raw.taskId);
    if (!status || (!query && !taskId)) {
      return null;
    }
    return taskId
      ? {action: 'move', query, status, taskId}
      : {action: 'move', query, status};
  }
  if (action === 'reschedule') {
    const query = cardQuery(raw.query);
    const taskId = stringField(raw.taskId);
    const schedule = scheduleFields(raw);
    if ((!query && !taskId) || !schedule) {
      return null;
    }
    return taskId
      ? {action: 'reschedule', query, taskId, ...schedule}
      : {action: 'reschedule', query, ...schedule};
  }
  const draft = parseOnDeviceTaskReply(reply);
  if (!draft) {
    return null;
  }
  return {action: 'create', draft};
}

export async function cleanWithGemini(
  sentence: string,
  clock: Clock,
  options: {
    apiKey: string | undefined;
    fetchImpl?: typeof fetch;
    cards?: SpeechCard[];
  },
): Promise<GeminiTurn | null> {
  const text = sentence.trim();
  const apiKey = options.apiKey?.trim();
  if (!text || !apiKey) {
    return null;
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(geminiTaskUrl(), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{text: geminiTaskPrompt(text, clock, options.cards ?? [])}],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: 'application/json',
          thinkingConfig: {thinkingBudget: 0},
        },
      }),
      signal: AbortSignal.timeout(MODEL_WAIT_MS),
    });
    if (!response.ok) {
      return null;
    }
    const reply = replyText(await response.json());
    if (!reply) {
      return null;
    }
    return parseGeminiTurn(reply);
  } catch {
    return null;
  }
}

function readJsonObject(reply: string): Record<string, unknown> | null {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    const value = JSON.parse(reply.slice(start, end + 1)) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function cardQuery(value: unknown): string {
  return stringField(value).replace(/\b(?:prayera|priora|para)\b/gi, 'Priora');
}

function statusField(value: unknown): TaskStatus | null {
  const raw = stringField(value).toUpperCase().replace(/[\s-]+/g, '_');
  if (raw === 'TODO' || raw === 'TO_DO') {
    return TASK_STATUS.TODO;
  }
  if (raw === 'IN_PROGRESS') {
    return TASK_STATUS.IN_PROGRESS;
  }
  if (raw === 'COMPLETED' || raw === 'DONE' || raw === 'COMPLETE') {
    return TASK_STATUS.COMPLETED;
  }
  if (raw === 'NOT_REQUIRED') {
    return TASK_STATUS.NOT_REQUIRED;
  }
  return null;
}

function scheduleFields(raw: Record<string, unknown>): {
  reminderDate: string | null;
  reminderTime: string | null;
  ambiguousTime: {hour: number; minute: number} | null;
  warnings: Array<'missing_ampm' | 'skipped_date'>;
} | null {
  const reminderDate = nullableString(raw.reminderDate);
  if (reminderDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(reminderDate)) {
    return null;
  }
  const reminderTime = nullableString(raw.reminderTime);
  if (
    reminderTime !== null &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)
  ) {
    return null;
  }
  if (raw.needsAmpm === true && reminderTime === null) {
    const hour = typeof raw.hour === 'number' ? raw.hour : null;
    const minute = typeof raw.minute === 'number' ? raw.minute : 0;
    if (hour === null || hour < 1 || hour > 12 || minute < 0 || minute > 59) {
      return null;
    }
    return {
      reminderDate,
      reminderTime: null,
      ambiguousTime: {hour, minute},
      warnings: ['missing_ampm'],
    };
  }
  if (!reminderDate && !reminderTime) {
    return null;
  }
  return {
    reminderDate,
    reminderTime: reminderDate && !reminderTime ? '09:30' : reminderTime,
    ambiguousTime: null,
    warnings: [],
  };
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return typeof value === 'string' ? value.trim() : null;
}

function geminiTaskUrl(): string {
  return (
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    `${GEMINI_TASK_MODEL}:generateContent`
  );
}

function replyText(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const candidates = (payload as {candidates?: unknown}).candidates;
  if (!Array.isArray(candidates) || !candidates[0]) {
    return null;
  }
  const content = (candidates[0] as {content?: {parts?: GeminiPart[]}}).content;
  const parts = content?.parts;
  if (!Array.isArray(parts)) {
    return null;
  }
  const text = parts
    .filter((part) => part && !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
  return text || null;
}
