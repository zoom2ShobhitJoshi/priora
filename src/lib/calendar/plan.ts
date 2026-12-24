import {createHash} from 'node:crypto';
import {ACTIVE_STATUSES, type TaskStatus} from '@/lib/constants';

export type CalendarTask = {
  id: string;
  title: string;
  status: string;
  reminderAt: Date | null;
};

export type CalendarLinkRow = {
  taskId: string;
  title: string;
  reminderAt: Date;
};

export type CalendarStep =
  | {kind: 'save'; taskId: string; title: string; reminderAt: Date}
  | {kind: 'remove'; taskId: string};

/** The same task always gets the same event, so a retry cannot make two. */
export function eventIdFor(taskId: string): string {
  return `priora${createHash('sha256').update(taskId).digest('hex').slice(0, 40)}`;
}

function isActive(task: CalendarTask): boolean {
  return ACTIVE_STATUSES.includes(task.status as TaskStatus);
}

/** What has to change for the calendar to match the board. */
export function planCalendar(
  tasks: CalendarTask[],
  links: CalendarLinkRow[],
  now: Date,
): CalendarStep[] {
  const linked = new Map(links.map((link) => [link.taskId, link]));
  const wanted = new Set<string>();
  const steps: CalendarStep[] = [];
  for (const task of tasks) {
    if (!isActive(task) || !task.reminderAt) {
      continue;
    }
    wanted.add(task.id);
    const link = linked.get(task.id);
    const same =
      link?.title === task.title &&
      link.reminderAt.getTime() === task.reminderAt.getTime();
    // A reminder that already passed can no longer alert anyone.
    if (same || (!link && task.reminderAt <= now)) {
      continue;
    }
    steps.push({
      kind: 'save',
      taskId: task.id,
      title: task.title,
      reminderAt: task.reminderAt,
    });
  }
  for (const link of links) {
    if (!wanted.has(link.taskId)) {
      steps.push({kind: 'remove', taskId: link.taskId});
    }
  }
  return steps;
}

/**
 * The new time when an event was moved in Google Calendar. A change made in
 * Priora since the last sync wins.
 */
export function movedInCalendar(
  task: CalendarTask,
  link: CalendarLinkRow,
  eventStart: Date | null,
): Date | null {
  if (
    !eventStart ||
    Number.isNaN(eventStart.getTime()) ||
    !isActive(task) ||
    task.reminderAt?.getTime() !== link.reminderAt.getTime() ||
    eventStart.getTime() === link.reminderAt.getTime()
  ) {
    return null;
  }
  return eventStart;
}
