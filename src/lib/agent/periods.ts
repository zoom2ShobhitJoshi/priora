import {formatInTimeZone} from 'date-fns-tz';
import type {CompletedPeriod} from '@/lib/agent/intents';
import {
  addDays,
  dayIn,
  endOfDay,
  startOfDay,
  weekdayOf,
  zoneLabel,
  type Clock,
} from '@/lib/time-zone';

export type PeriodRange = {
  start: Date;
  end: Date;
  label: string;
};

/** The day, the week from Monday, or the month that the clock shows. */
export function periodRange(period: CompletedPeriod, clock: Clock): PeriodRange {
  const {zone} = clock;
  const today = dayIn(clock);
  let first = today;
  let last = today;
  if (period === 'week') {
    first = addDays(today, -((weekdayOf(today) + 6) % 7));
    last = addDays(first, 6);
  } else if (period === 'month') {
    first = `${today.slice(0, 7)}-01`;
    // 31 days on is always in the next month.
    last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  }
  const start = startOfDay(first, zone);
  const end = endOfDay(last, zone);
  const show = (date: Date, format: string) =>
    formatInTimeZone(date, zone, format);
  const name =
    period === 'day'
      ? show(start, 'd MMM yyyy')
      : period === 'week'
        ? `Week of ${show(start, 'd MMM')} – ${show(end, 'd MMM yyyy')}`
        : show(start, 'MMMM yyyy');
  return {start, end, label: `${name} (${zoneLabel(clock.now, zone)})`};
}
