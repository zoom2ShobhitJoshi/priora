import type {AgentIntent} from '@/lib/agent/intents';
import {COLUMN_LABELS, TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {combineDateAndTime, formatReminder} from '@/lib/reminder-time';

export type SpokenTask = {
  id: string;
  title: string;
  status: string;
};

export type SpokenChangeDraft = {
  taskId: string;
  title: string;
  kind: 'move' | 'reschedule';
  status?: TaskStatus;
  fromStatus: string;
  reminderDate: string | null;
  reminderTime: string | null;
  ambiguousTime: {hour: number; minute: number} | null;
  warnings: Array<'missing_ampm' | 'skipped_date'>;
};

const ACTIVE = new Set<string>([TASK_STATUS.TODO, TASK_STATUS.IN_PROGRESS]);

export function matchSpokenTasks(
  tasks: SpokenTask[],
  query: string,
  heard?: string,
): SpokenTask[] {
  const needle = query.trim().toLowerCase();
  if (!needle && !heard?.trim()) {
    return [];
  }
  if (!heard) {
    const exact = tasks.filter((task) => task.title.toLowerCase() === needle);
    if (exact.length > 0) {
      return preferActive(exact);
    }
  }
  return closestByWords(tasks, heard ?? query);
}

function closestByWords(tasks: SpokenTask[], needle: string): SpokenTask[] {
  const wanted = spokenWords(needle);
  if (wanted.length === 0) {
    return [];
  }
  const ranked = tasks
    .map((task) => {
      const words = contentWords(task.title);
      const hit = words.filter((word) => wanted.includes(word)).length;
      return {
        task,
        hit,
        missing: words.length - hit,
        extra: wanted.filter((word) => !words.includes(word)).length,
      };
    })
    .filter((row) => row.hit > 0);
  if (ranked.length === 0) {
    return [];
  }
  const best = ranked.reduce((top, row) =>
    row.hit > top.hit ||
    (row.hit === top.hit && row.missing < top.missing) ||
    (row.hit === top.hit &&
      row.missing === top.missing &&
      row.extra < top.extra)
      ? row
      : top,
  );
  return preferActive(
    ranked
      .filter(
        (row) =>
          row.hit === best.hit &&
          row.missing === best.missing &&
          row.extra === best.extra,
      )
      .map((row) => row.task),
  );
}

function spokenWords(value: string): string[] {
  const cleaned = value
    .replace(
      /\b(?:no longer required|not required|not needed|do not need|don't need|dont need|isn't required|is not required|in progress|to-do|to do|completed|complete|done|todo)\b/gi,
      ' ',
    )
    .replace(/\b(?:um|uh|er|erm|ah|hmm|hm|it's|its|please|hey)\b/gi, ' ');
  return contentWords(cleaned);
}

function preferActive(tasks: SpokenTask[]): SpokenTask[] {
  const active = tasks.filter((task) => ACTIVE.has(task.status));
  return active.length > 0 ? active : tasks;
}

function contentWords(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !WORD_GAP.has(word));
}

const WORD_GAP = new Set([
  'a',
  'an',
  'and',
  'at',
  'for',
  'of',
  'on',
  'the',
  'to',
  'with',
]);

export function planSpokenChange(
  intent: Extract<AgentIntent, {type: 'move' | 'reschedule'}>,
  tasks: SpokenTask[],
  zone: string,
  heard?: string,
): {text: string; change?: SpokenChangeDraft} {
  const matches = matchSpokenTasks(tasks, intent.query, heard);
  if (matches.length === 0) {
    return {text: `No card matched “${intent.query}”.`};
  }
  if (matches.length > 1) {
    const lines = [
      `Several cards match “${intent.query}”. Say more of the title:`,
      ...matches.map((task) => `- ${task.title} — ${statusLabel(task.status)}`),
    ];
    return {text: lines.join('\n')};
  }

  const task = matches[0];
  if (intent.type === 'move') {
    return planMove(task, intent.status);
  }
  return planReschedule(task, intent, zone);
}

function planMove(
  task: SpokenTask,
  status: TaskStatus,
): {text: string; change?: SpokenChangeDraft} {
  const toLabel = COLUMN_LABELS[status];
  if (task.status === status) {
    return {text: `“${task.title}” is already in ${toLabel}.`};
  }
  return {
    text:
      `Move “${task.title}” from ${statusLabel(task.status)} to ${toLabel}. ` +
      'Nothing changes until you confirm.',
    change: draftFrom(task, {
      kind: 'move',
      status,
      reminderDate: null,
      reminderTime: null,
      ambiguousTime: null,
      warnings: [],
    }),
  };
}

function planReschedule(
  task: SpokenTask,
  intent: Extract<AgentIntent, {type: 'reschedule'}>,
  zone: string,
): {text: string; change?: SpokenChangeDraft} {
  if (
    task.status === TASK_STATUS.COMPLETED ||
    task.status === TASK_STATUS.NOT_REQUIRED
  ) {
    return {
      text:
        `“${task.title}” is ${statusLabel(task.status)}, ` +
        'so it can’t take a new reminder.',
    };
  }
  if (intent.warnings.includes('skipped_date') && !intent.reminderDate) {
    return {
      text:
        `I could not read a date for “${task.title}”. ` +
        'Try “Friday at 4pm” or “tomorrow at 9:30”.',
    };
  }

  const when =
    intent.reminderDate && intent.reminderTime
      ? formatReminder(
          combineDateAndTime(intent.reminderDate, intent.reminderTime, zone),
          zone,
        )
      : null;
  const needsAmpm = intent.warnings.includes('missing_ampm');
  const text = needsAmpm
    ? `Set the reminder on “${task.title}”${when ? ` to ${when}` : ''}. Choose am or pm before confirming.`
    : `Set the reminder on “${task.title}” to ${when}. Nothing changes until you confirm.`;

  return {
    text,
    change: draftFrom(task, {
      kind: 'reschedule',
      reminderDate: intent.reminderDate,
      reminderTime: intent.reminderTime,
      ambiguousTime: intent.ambiguousTime,
      warnings: intent.warnings,
    }),
  };
}

function draftFrom(
  task: SpokenTask,
  patch: Omit<SpokenChangeDraft, 'taskId' | 'title' | 'fromStatus'>,
): SpokenChangeDraft {
  return {
    taskId: task.id,
    title: task.title,
    fromStatus: task.status,
    ...patch,
  };
}

export function applyGeminiChoice(
  choice: {
    action: 'move' | 'reschedule';
    taskId?: string;
    query: string;
    status?: TaskStatus;
    reminderDate?: string | null;
    reminderTime?: string | null;
    ambiguousTime?: {hour: number; minute: number} | null;
    warnings?: Array<'missing_ampm' | 'skipped_date'>;
  },
  tasks: SpokenTask[],
  zone: string,
  heard: string,
): {text: string; change?: SpokenChangeDraft} | null {
  const chosen = choice.taskId
    ? tasks.find((task) => task.id === choice.taskId)
    : undefined;
  if (choice.taskId && !chosen) {
    return null;
  }
  const pool = chosen ? [chosen] : tasks;
  const query = chosen ? chosen.title : choice.query;
  if (!query.trim()) {
    return null;
  }
  if (choice.action === 'move') {
    if (!choice.status) {
      return null;
    }
    return planSpokenChange(
      {type: 'move', query, status: choice.status},
      pool,
      zone,
    );
  }
  return planSpokenChange(
    {
      type: 'reschedule',
      query,
      reminderDate: choice.reminderDate ?? null,
      reminderTime: choice.reminderTime ?? null,
      ambiguousTime: choice.ambiguousTime ?? null,
      warnings: choice.warnings ?? [],
    },
    pool,
    zone,
    heard,
  );
}

function statusLabel(status: string): string {
  if (status in COLUMN_LABELS) {
    return COLUMN_LABELS[status as TaskStatus];
  }
  return status;
}
