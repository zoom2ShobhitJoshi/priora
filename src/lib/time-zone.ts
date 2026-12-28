import {formatInTimeZone, fromZonedTime} from 'date-fns-tz';

/** Used until a person's own time zone is known. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** A moment, and the time zone of the person it is for. */
export type Clock = {now: Date; zone: string};

/** Browsers still use the old name. Every device knows the new one. */
const RENAMED: Record<string, string> = {'Asia/Calcutta': 'Asia/Kolkata'};

/** A name every device can use, such as "Europe/Paris", or null. */
export function parseTimeZone(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^(UTC|[A-Za-z_]+\/[\w+/-]{1,50})$/.test(raw)) {
    return null;
  }
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: raw});
  } catch {
    return null;
  }
  return RENAMED[raw] ?? raw;
}

/** All time zones to choose from, with `current` always among them. */
export function timeZoneOptions(current: string): string[] {
  const names = Intl.supportedValuesOf('timeZone').map(
    (name) => RENAMED[name] ?? name,
  );
  return [...new Set([...names, 'UTC', current])].sort();
}

/** Like "IST", "EST" or "GMT+1". */
export function zoneLabel(date: Date, zone: string): string {
  if (zone === DEFAULT_TIME_ZONE) {
    return 'IST';
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    timeZoneName: 'short',
  }).formatToParts(date);
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? zone;
}

/** The calendar day there, as yyyy-MM-dd. */
export function dayIn({now, zone}: Clock): string {
  return formatInTimeZone(now, zone, 'yyyy-MM-dd');
}

export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + days))
    .toISOString()
    .slice(0, 10);
}

/** 0 is Sunday. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function startOfDay(day: string, zone: string): Date {
  return fromZonedTime(`${day}T00:00:00`, zone);
}

/** From the next day's start, because a day can last 23 or 25 hours. */
export function endOfDay(day: string, zone: string): Date {
  return new Date(startOfDay(addDays(day, 1), zone).getTime() - 1);
}
