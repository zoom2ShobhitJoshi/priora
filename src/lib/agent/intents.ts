import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {
  parseDictatedTask,
  parseSpokenSchedule,
  prepareSpeech,
  type DictatedTaskDraft,
} from '@/lib/agent/dictate';
import type {Clock} from '@/lib/time-zone';

export type CompletedPeriod = 'day' | 'week' | 'month';

export type AgentIntent =
  | {type: 'help'}
  | {type: 'board_summary'}
  | {type: 'completed'; period: CompletedPeriod}
  | {type: 'search'; query: string}
  | {type: 'create'; draft: DictatedTaskDraft}
  | {type: 'move'; query: string; status: TaskStatus}
  | {
      type: 'reschedule';
      query: string;
      reminderDate: string | null;
      reminderTime: string | null;
      ambiguousTime: {hour: number; minute: number} | null;
      warnings: Array<'missing_ampm' | 'skipped_date'>;
    }
  | {type: 'unknown'};

const SEARCH_PREFIX =
  /^(find(?:\s+task)?|search(?:\s+for)?|where\s+is|look(?:ing)?\s+for)\s+/i;

export function parseAgentIntent(
  raw: string,
  clock: Clock,
): AgentIntent {
  const message = normalizeCommand(raw.trim().replace(/\s+/g, ' '));
  if (!message) {
    return {type: 'unknown'};
  }

  const draft = parseDictatedTask(message, clock);
  if (draft) {
    return {type: 'create', draft};
  }

  const change = parseBoardChange(prepareSpeech(message), clock);
  if (change) {
    return change;
  }

  const lower = message.toLowerCase();

  if (
    /\b(help|what can you|how do i|commands)\b/.test(lower) ||
    lower === '?'
  ) {
    return {type: 'help'};
  }

  if (
    /\b(board summary|status of (my )?board|what('?s| is) on my board|overview)\b/.test(
      lower,
    )
  ) {
    return {type: 'board_summary'};
  }

  const completed =
    /\b(completed|completion|finished|finish|done)\b/.test(lower) ||
    /\bwhat did i (finish|complete|do)\b/.test(lower);

  if (completed) {
    if (/\b(month|monthly)\b/.test(lower)) {
      return {type: 'completed', period: 'month'};
    }
    if (/\b(week|weekly)\b/.test(lower)) {
      return {type: 'completed', period: 'week'};
    }
    if (/\b(today|daily|day)\b/.test(lower)) {
      return {type: 'completed', period: 'day'};
    }
  }

  const searchMatch = message.match(SEARCH_PREFIX);
  if (searchMatch) {
    const query = message.slice(searchMatch[0].length).trim();
    if (query) {
      return {type: 'search', query};
    }
  }

  return {type: 'unknown'};
}

function normalizeCommand(message: string): string {
  return message
    .replace(/^(?:(?:please|hey|can you|could you|would you)\s+)+/i, '')
    .replace(
      /\b(?:has|is|was)\s+(?=done\b|complete\b|completed\b|not required\b)/gi,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const CHANGE_START =
  /^(?:move|put|reschedule|push|delay|postpone|set the reminder|change the reminder|update the reminder)\b/i;

/** True while a sentence is heading toward a move or a new reminder. */
export function isSpokenChangeStart(text: string): boolean {
  return CHANGE_START.test(text.trim());
}

const STATUS_PHRASE =
  'in progress|not required|to-do|to do|todo|completed|complete|done';

function parseBoardChange(
  message: string,
  clock: Clock,
): Extract<AgentIntent, {type: 'move' | 'reschedule'}> | null {
  return (
    parseMove(message) ??
    parseReschedule(message, clock) ??
    parseLooseMove(message)
  );
}

const NOT_REQUIRED_PHRASE =
  /\b(?:no longer required|not required|not needed|do not need|don't need|dont need|isn'?t required|is not required)\b/i;

function parseLooseMove(
  message: string,
): Extract<AgentIntent, {type: 'move'}> | null {
  const dropped = message.match(NOT_REQUIRED_PHRASE);
  if (dropped) {
    return looseMove(message, dropped[0], TASK_STATUS.NOT_REQUIRED);
  }
  if (
    /\b(?:mark|marked|mock)\b/i.test(message) &&
    /\brequire(?:d)?\b/i.test(message)
  ) {
    return looseMove(
      message,
      /\b(?:not\s+)?require(?:d)?\b/i,
      TASK_STATUS.NOT_REQUIRED,
    );
  }
  return null;
}

function looseMove(
  message: string,
  phrase: string | RegExp,
  status: TaskStatus,
): Extract<AgentIntent, {type: 'move'}> | null {
  const query = cleanQuery(
    message
      .replace(phrase, ' ')
      .replace(
        /\b(?:um|uh|er|erm|ah|hmm|hm|it's|its|it|task|tasks|marked|mark|mock|move|put|please|hey|so|well|i)\b/gi,
        ' ',
      ),
  );
  if (!query) {
    return null;
  }
  return {type: 'move', query, status};
}

function parseMove(
  message: string,
): Extract<AgentIntent, {type: 'move'}> | null {
  const verb = message.match(/^(?:move|put|mark)\s+(.+)$/i);
  if (!verb) {
    return null;
  }
  const match = verb[1].trim().match(
    new RegExp(
      `^(.*?)(?:\\s+(?:as|to|into))?\\s+(${STATUS_PHRASE})[.!?]*$`,
      'i',
    ),
  );
  if (!match) {
    return null;
  }
  const query = cleanQuery(match[1]);
  const status = statusFromPhrase(match[2]);
  if (!query || !status) {
    return null;
  }
  return {type: 'move', query, status};
}

function parseReschedule(
  message: string,
  clock: Clock,
): Extract<AgentIntent, {type: 'reschedule'}> | null {
  const patterns = [
    /^(?:set|change|update)\s+the\s+reminder\s+(?:for|on|of)\s+(.+)\s+(?:to|until|till)\s+(.+)$/i,
    /^(?:reschedule|push|delay|postpone)\s+(.+)\s+(?:to|until|till|for)\s+(.+)$/i,
    /^move\s+(.+)\s+(?:to|until|till)\s+(.+)$/i,
  ];
  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (!match) {
      continue;
    }
    const query = cleanQuery(match[1]);
    if (!query) {
      continue;
    }
    const schedule = parseSpokenSchedule(match[2], clock);
    if (!schedule.recognized) {
      continue;
    }
    return {
      type: 'reschedule',
      query,
      reminderDate: schedule.reminderDate,
      reminderTime: schedule.reminderTime,
      ambiguousTime: schedule.ambiguousTime,
      warnings: schedule.warnings,
    };
  }
  return null;
}

function statusFromPhrase(phrase: string): TaskStatus | null {
  const value = phrase.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ');
  if (value === 'todo' || value === 'to do') {
    return TASK_STATUS.TODO;
  }
  if (value === 'in progress') {
    return TASK_STATUS.IN_PROGRESS;
  }
  if (value === 'done' || value === 'complete' || value === 'completed') {
    return TASK_STATUS.COMPLETED;
  }
  if (value === 'not required') {
    return TASK_STATUS.NOT_REQUIRED;
  }
  return null;
}

function cleanQuery(value: string): string {
  return value
    .trim()
    .replace(/^(?:the|a|an)\s+/i, '')
    .replace(/[.?!,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AGENT_HELP_TEXT = `I can answer questions about **your** Priora tasks:

- **Add a task** — e.g. \`add ship the invoice tomorrow at 4pm high\`
- **Move a card** — e.g. \`move the invoice to in progress\`
- **Mark done** — e.g. \`mark the invoice done\`
- **Reschedule** — e.g. \`push the deploy to Friday at 4pm\`
- **Find a task** — e.g. \`find payroll review\`
- **Daily completed** — e.g. \`what did I finish today?\`
- **Weekly completed** — e.g. \`weekly completed list for my CEO\`
- **Monthly completed** — e.g. \`show monthly completed tasks\`
- **Board summary** — e.g. \`board summary\`

Completed reports are markdown you can copy and share. Times use the time zone in Settings.`;
