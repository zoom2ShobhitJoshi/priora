import {formatInTimeZone, fromZonedTime} from 'date-fns-tz';
import {ACTIVE_STATUSES} from '@/lib/constants';
import {zoneLabel} from '@/lib/time-zone';

/** Like "26 Dec 2026, 9:30 AM IST". */
export function formatReminder(date: Date, zone: string): string {
  const time = formatInTimeZone(date, zone, 'dd MMM yyyy, h:mm a');
  return `${time} ${zoneLabel(date, zone)}`;
}

export function toDateInputValue(date: Date, zone: string): string {
  return formatInTimeZone(date, zone, 'yyyy-MM-dd');
}

export function toTimeInputValue(date: Date, zone: string): string {
  return formatInTimeZone(date, zone, 'HH:mm');
}

/** The moment when clocks in `zone` show this date and time. */
export function combineDateAndTime(
  dateIso: string,
  timeHm: string,
  zone: string,
): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hour, minute] = timeHm.split(':').map(Number);
  if (!y || !m || !d || hour === undefined || minute === undefined) {
    throw new Error('Invalid date or time');
  }
  const two = (value: number) => String(value).padStart(2, '0');
  return fromZonedTime(
    `${y}-${two(m)}-${two(d)}T${two(hour)}:${two(minute)}:00`,
    zone,
  );
}

/** Optional reminder for create flows: no date means no reminder. */
export function optionalReminderAt(
  dateIso: string | null | undefined,
  timeHm: string | null | undefined,
  zone: string,
): Date | null {
  const date = dateIso?.trim();
  if (!date) {
    return null;
  }
  const time = timeHm?.trim() || '09:30';
  return combineDateAndTime(date, time, zone);
}

/** Open Todo or In Progress card whose reminder time has already passed. */
export function isOverdueOpenReminder(
  reminderAt: Date | null,
  status: string,
  now: Date,
): boolean {
  if (!reminderAt) {
    return false;
  }
  if (!ACTIVE_STATUSES.includes(status as (typeof ACTIVE_STATUSES)[number])) {
    return false;
  }
  return reminderAt.getTime() <= now.getTime();
}

export function isDueReminder(
  reminderAt: Date,
  now: Date,
  alreadyFired: boolean,
): boolean {
  if (alreadyFired) return false;
  return reminderAt.getTime() <= now.getTime();
}
