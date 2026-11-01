import {fromZonedTime, toZonedTime, formatInTimeZone} from 'date-fns-tz';
import {
  ACTIVE_STATUSES,
  DEFAULT_REMINDER_HOUR,
  DEFAULT_REMINDER_MINUTE,
  REMINDER_TIMEZONE,
} from '@/lib/constants';

/** Build a Date for a calendar day in IST at the given local time (default 09:30). */
export function reminderAtFromIstParts(
  year: number,
  month: number,
  day: number,
  hour: number = DEFAULT_REMINDER_HOUR,
  minute: number = DEFAULT_REMINDER_MINUTE,
): Date {
  const local = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
  return fromZonedTime(local, REMINDER_TIMEZONE);
}

/** Default reminder datetime: selected IST date at 09:30. */
export function defaultReminderAtForDate(dateIso: string): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid date: ${dateIso}`);
  }
  return reminderAtFromIstParts(y, m, d);
}

export function formatReminderIst(date: Date): string {
  return formatInTimeZone(date, REMINDER_TIMEZONE, 'dd MMM yyyy, h:mm a') + ' IST';
}

export function toIstDateInputValue(date: Date = new Date()): string {
  return formatInTimeZone(date, REMINDER_TIMEZONE, 'yyyy-MM-dd');
}

export function toIstTimeInputValue(date: Date): string {
  return formatInTimeZone(date, REMINDER_TIMEZONE, 'HH:mm');
}

export function combineIstDateAndTime(dateIso: string, timeHm: string): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hour, minute] = timeHm.split(':').map(Number);
  if (!y || !m || !d || hour === undefined || minute === undefined) {
    throw new Error('Invalid date or time');
  }
  return reminderAtFromIstParts(y, m, d, hour, minute);
}

/** Optional reminder for create flows: no date means no reminder. */
export function optionalReminderAt(
  dateIso?: string | null,
  timeHm?: string | null,
): Date | null {
  const date = dateIso?.trim();
  if (!date) {
    return null;
  }
  const time = timeHm?.trim() || '09:30';
  return combineIstDateAndTime(date, time);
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

export function nowInIst(): Date {
  return toZonedTime(new Date(), REMINDER_TIMEZONE);
}
