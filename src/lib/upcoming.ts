import {formatInTimeZone} from 'date-fns-tz';
import {periodRange} from '@/lib/agent/periods';
import {
  addDays,
  dayIn,
  endOfDay,
  zoneLabel,
  type Clock,
} from '@/lib/time-zone';

export type UpcomingGroup<T> = {
  key: 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';
  label: string;
  tasks: T[];
};

/** Sort dated tasks into the person's own days, soonest first. Empty groups are left out. */
export function groupUpcoming<T extends {reminderAt: Date | null}>(
  tasks: T[],
  clock: Clock,
): UpcomingGroup<T>[] {
  const {now, zone} = clock;
  const dayNow = dayIn(clock);
  const todayEnd = endOfDay(dayNow, zone).getTime();
  const tomorrowEnd = endOfDay(addDays(dayNow, 1), zone).getTime();
  const weekEnd = periodRange('week', clock).end.getTime();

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
export function formatUpcoming(date: Date, zone: string): string {
  const time = formatInTimeZone(date, zone, 'EEEE, d MMM yyyy, h:mm a');
  return `${time} ${zoneLabel(date, zone)}`;
}
