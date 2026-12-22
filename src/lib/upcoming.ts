import {formatInTimeZone} from 'date-fns-tz';
import {istPeriodRange} from '@/lib/agent/periods';
import {REMINDER_TIMEZONE} from '@/lib/constants';

export type UpcomingGroup<T> = {
  key: 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';
  label: string;
  tasks: T[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sort dated tasks into IST days, soonest first. Empty groups are left out. */
export function groupUpcoming<T extends {reminderAt: Date | null}>(
  tasks: T[],
  now: Date,
): UpcomingGroup<T>[] {
  const todayEnd = istPeriodRange('day', now).end.getTime();
  // India has no daylight saving, so a day is always 24 hours.
  const tomorrowEnd = todayEnd + DAY_MS;
  const weekEnd = istPeriodRange('week', now).end.getTime();

  const groups: UpcomingGroup<T>[] = [
    {key: 'overdue', label: 'Overdue', tasks: []},
    {key: 'today', label: 'Today', tasks: []},
    {key: 'tomorrow', label: 'Tomorrow', tasks: []},
    {key: 'week', label: 'This week', tasks: []},
    {key: 'later', label: 'Later', tasks: []},
  ];
  const [overdue, today, tomorrow, week, later] = groups;

  const dated = tasks
    .flatMap((task) =>
      task.reminderAt ? [{task, at: task.reminderAt.getTime()}] : [],
    )
    .sort((a, b) => a.at - b.at);

  for (const {task, at} of dated) {
    const group =
      at <= now.getTime()
        ? overdue
        : at <= todayEnd
          ? today
          : at <= tomorrowEnd
            ? tomorrow
            : at <= weekEnd
              ? week
              : later;
    group.tasks.push(task);
  }

  return groups.filter((group) => group.tasks.length > 0);
}

/** Like "Saturday, 26 Dec 2026, 9:30 AM IST". */
export function formatUpcomingIst(date: Date): string {
  return (
    formatInTimeZone(date, REMINDER_TIMEZONE, 'EEEE, d MMM yyyy, h:mm a') +
    ' IST'
  );
}
