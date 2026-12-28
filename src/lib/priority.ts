import {TASK_STATUS, type TaskStatus} from '@/lib/constants';

export const TASK_PRIORITY = {
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
} as const;

export type TaskPriority = (typeof TASK_PRIORITY)[keyof typeof TASK_PRIORITY];

export const PRIORITY_OPTIONS: TaskPriority[] = [
  TASK_PRIORITY.HIGH,
  TASK_PRIORITY.MEDIUM,
  TASK_PRIORITY.LOW,
];

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

/** Marker colors for the three priorities, same in light and dark. */
export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  HIGH: 'var(--priority-high)',
  MEDIUM: 'var(--priority-medium)',
  LOW: 'var(--priority-low)',
};

export function parsePriority(raw: string | null | undefined): TaskPriority {
  const value = raw?.trim().toUpperCase();
  if (value === TASK_PRIORITY.HIGH || value === TASK_PRIORITY.LOW) {
    return value;
  }
  if (value === TASK_PRIORITY.MEDIUM) {
    return TASK_PRIORITY.MEDIUM;
  }
  return TASK_PRIORITY.MEDIUM;
}

/** Tick finishes an active card. Tick again on a finished card returns it to Todo. */
export function statusAfterTick(status: string): TaskStatus {
  if (status === TASK_STATUS.COMPLETED) {
    return TASK_STATUS.TODO;
  }
  return TASK_STATUS.COMPLETED;
}
