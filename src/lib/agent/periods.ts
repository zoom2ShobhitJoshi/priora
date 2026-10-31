import {formatInTimeZone, fromZonedTime, toZonedTime} from 'date-fns-tz';
import type {CompletedPeriod} from '@/lib/agent/intents';
import {REMINDER_TIMEZONE} from '@/lib/constants';

export type IstPeriodRange = {
  start: Date;
  end: Date;
  label: string;
};

function istParts(now: Date) {
  const zoned = toZonedTime(now, REMINDER_TIMEZONE);
  return {
    year: zoned.getFullYear(),
    month: zoned.getMonth() + 1,
    day: zoned.getDate(),
    // getDay: 0 Sun … 6 Sat; convert to Mon=0 … Sun=6
    weekdayMon0: (zoned.getDay() + 6) % 7,
  };
}

function startOfIstDay(year: number, month: number, day: number): Date {
  const local = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00`;
  return fromZonedTime(local, REMINDER_TIMEZONE);
}

function endOfIstDay(year: number, month: number, day: number): Date {
  const local = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T23:59:59.999`;
  return fromZonedTime(local, REMINDER_TIMEZONE);
}

function addIstCalendarDays(
  year: number,
  month: number,
  day: number,
  delta: number,
): {year: number; month: number; day: number} {
  const noonUtc = fromZonedTime(
    `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00`,
    REMINDER_TIMEZONE,
  );
  const shifted = new Date(noonUtc.getTime() + delta * 24 * 60 * 60 * 1000);
  const zoned = toZonedTime(shifted, REMINDER_TIMEZONE);
  return {
    year: zoned.getFullYear(),
    month: zoned.getMonth() + 1,
    day: zoned.getDate(),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function istPeriodRange(
  period: CompletedPeriod,
  now: Date = new Date(),
): IstPeriodRange {
  const {year, month, day, weekdayMon0} = istParts(now);

  if (period === 'day') {
    const start = startOfIstDay(year, month, day);
    const end = endOfIstDay(year, month, day);
    const label = `${formatInTimeZone(start, REMINDER_TIMEZONE, 'd MMM yyyy')} (IST)`;
    return {start, end, label};
  }

  if (period === 'week') {
    const monday = addIstCalendarDays(year, month, day, -weekdayMon0);
    const sunday = addIstCalendarDays(monday.year, monday.month, monday.day, 6);
    const start = startOfIstDay(monday.year, monday.month, monday.day);
    const end = endOfIstDay(sunday.year, sunday.month, sunday.day);
    const from = formatInTimeZone(start, REMINDER_TIMEZONE, 'd MMM');
    const to = formatInTimeZone(end, REMINDER_TIMEZONE, 'd MMM yyyy');
    return {
      start,
      end,
      label: `Week of ${from} – ${to} (IST)`,
    };
  }

  const start = startOfIstDay(year, month, 1);
  const lastDay = daysInMonth(year, month);
  const end = endOfIstDay(year, month, lastDay);
  const label = `${formatInTimeZone(start, REMINDER_TIMEZONE, 'MMMM yyyy')} (IST)`;
  return {start, end, label};
}
