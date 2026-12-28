import {periodRange} from '@/lib/agent/periods';
import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {parsePriority, type TaskPriority} from '@/lib/priority';
import type {Clock} from '@/lib/time-zone';

export type BoardPeriod = 'all' | 'day' | 'week' | 'month';
export type BoardLimit = number | 'all';
export type BoardPriority = 'all' | TaskPriority;

export type BoardFilter = {
  period: BoardPeriod;
  limit: BoardLimit;
  priority?: BoardPriority;
};

export type BoardFilterTask = {
  id: string;
  status: string;
  rank: number;
  priority?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  completedAt: Date | string | null;
};

export const BOARD_PERIOD_OPTIONS: {value: BoardPeriod; label: string}[] = [
  {value: 'all', label: 'All time'},
  {value: 'day', label: 'Today'},
  {value: 'week', label: 'This week'},
  {value: 'month', label: 'This month'},
];

export const BOARD_LIMIT_OPTIONS: {value: BoardLimit; label: string}[] = [
  {value: 10, label: '10 per column'},
  {value: 25, label: '25 per column'},
  {value: 50, label: '50 per column'},
  {value: 'all', label: 'Show all'},
];

export const BOARD_PRIORITY_OPTIONS: {value: BoardPriority; label: string}[] =
  [
    {value: 'all', label: 'All priorities'},
    {value: 'HIGH', label: 'High'},
    {value: 'MEDIUM', label: 'Medium'},
    {value: 'LOW', label: 'Low'},
  ];

export const DEFAULT_BOARD_FILTER: BoardFilter = {
  period: 'all',
  limit: 25,
  priority: 'all',
};

export function parseBoardFilter(raw: unknown): BoardFilter {
  const input =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const period = BOARD_PERIOD_OPTIONS.some((o) => o.value === input.period)
    ? (input.period as BoardPeriod)
    : DEFAULT_BOARD_FILTER.period;
  let limit: BoardLimit = DEFAULT_BOARD_FILTER.limit;
  if (input.limit === 'all') {
    limit = 'all';
  } else if (
    typeof input.limit === 'number' &&
    Number.isFinite(input.limit) &&
    input.limit > 0
  ) {
    limit = Math.floor(input.limit);
  }
  const priority = BOARD_PRIORITY_OPTIONS.some((o) => o.value === input.priority)
    ? (input.priority as BoardPriority)
    : DEFAULT_BOARD_FILTER.priority;
  return {period, limit, priority};
}

export function activityDateForBoardTask(
  task: BoardFilterTask,
): Date | null {
  if (task.status === TASK_STATUS.COMPLETED && task.completedAt) {
    return new Date(task.completedAt);
  }
  if (task.updatedAt) {
    return new Date(task.updatedAt);
  }
  if (task.createdAt) {
    return new Date(task.createdAt);
  }
  return null;
}

function inPeriod(
  task: BoardFilterTask,
  period: BoardPeriod,
  clock: Clock,
): boolean {
  if (period === 'all') {
    return true;
  }
  const at = activityDateForBoardTask(task);
  if (!at) {
    return false;
  }
  const range = periodRange(period, clock);
  return at.getTime() >= range.start.getTime() && at.getTime() <= range.end.getTime();
}

export function filterTasksForBoardDetailed<T extends BoardFilterTask>(
  tasks: T[],
  filter: BoardFilter,
  clock: Clock,
): {
  visible: T[];
  hiddenByStatus: Record<TaskStatus, number>;
} {
  const hiddenByStatus: Record<TaskStatus, number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    NOT_REQUIRED: 0,
  };

  const priority = filter.priority ?? 'all';
  const afterPeriod = tasks.filter(
    (task) =>
      inPeriod(task, filter.period, clock) &&
      (priority === 'all' || parsePriority(task.priority) === priority),
  );
  const byStatus = new Map<string, T[]>();

  for (const task of afterPeriod) {
    const list = byStatus.get(task.status) ?? [];
    list.push(task);
    byStatus.set(task.status, list);
  }

  const visible: T[] = [];
  for (const list of byStatus.values()) {
    list.sort((a, b) => a.rank - b.rank);
    const limited =
      filter.limit === 'all' ? list : list.slice(0, filter.limit);
    visible.push(...limited);
  }

  const visibleIds = new Set(visible.map((task) => task.id));
  for (const task of tasks) {
    if (visibleIds.has(task.id) || !(task.status in hiddenByStatus)) {
      continue;
    }
    hiddenByStatus[task.status as TaskStatus] += 1;
  }

  return {visible, hiddenByStatus};
}

export function filterTasksForBoard<T extends BoardFilterTask>(
  tasks: T[],
  filter: BoardFilter,
  clock: Clock,
): T[] {
  return filterTasksForBoardDetailed(tasks, filter, clock).visible;
}
