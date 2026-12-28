import {createHash} from 'node:crypto';
import {ACTIVE_STATUSES, type TaskStatus} from '@/lib/constants';

export type CalendarTask = {
  id: string;
  title: string;
  status: string;
  reminderAt: Date | null;
  updatedAt: Date;
};

export type CalendarLinkRow = {
  taskId: string;
  title: string;
  reminderAt: Date;
  sent: boolean;
  eventDeleted: boolean;
  refusedAt: Date | null;
};

export type CalendarStep =
  | {kind: 'save'; taskId: string; title: string; reminderAt: Date}
  | {kind: 'remove'; taskId: string};

/** A change Google turned down is tried again after this, or once it changes. */
const REFUSED_MS = 60 * 60_000;

/** The same task always gets the same event, so a retry cannot make two. */
export function eventIdFor(taskId: string): string {
  return `priora${createHash('sha256').update(taskId).digest('hex').slice(0, 40)}`;
}

function isActive(task: CalendarTask): boolean {
  return ACTIVE_STATUSES.includes(task.status as TaskStatus);
}

function heldBack(
  link: CalendarLinkRow,
  now: Date,
  task?: CalendarTask,
): boolean {
  return (
    link.refusedAt !== null &&
    now.getTime() - link.refusedAt.getTime() < REFUSED_MS &&
    !(task && task.updatedAt > link.refusedAt)
  );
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
    if (link) {
      const sameTime = link.reminderAt.getTime() === task.reminderAt.getTime();
      const same = link.sent && sameTime && link.title === task.title;
      // An event the person deleted comes back only with a new time.
      if (
        same ||
        (link.eventDeleted && sameTime) ||
        heldBack(link, now, task)
      ) {
        continue;
      }
    } else if (task.reminderAt <= now) {
      // A reminder that already passed can no longer alert anyone.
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
    if (!wanted.has(link.taskId) && !heldBack(link, now)) {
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
    // Google may still show the time from before an unconfirmed change.
    !link.sent ||
    task.reminderAt?.getTime() !== link.reminderAt.getTime() ||
    eventStart.getTime() === link.reminderAt.getTime()
  ) {
    return null;
  }
  return eventStart;
}
