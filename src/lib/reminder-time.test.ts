import {describe, expect, it} from 'vitest';
import {TASK_STATUS} from '@/lib/constants';
import {
  combineDateAndTime,
  formatReminder,
  isDueReminder,
  isOverdueOpenReminder,
  optionalReminderAt,
  toDateInputValue,
  toTimeInputValue,
} from '@/lib/reminder-time';

const INDIA = 'Asia/Kolkata';
const NEW_YORK = 'America/New_York';

describe('combineDateAndTime', () => {
  it('reads the time on the clocks of that time zone', () => {
    const iso = (zone: string, date = '2026-11-02') =>
      combineDateAndTime(date, '09:30', zone).toISOString();
    expect(iso(INDIA)).toBe('2026-11-02T04:00:00.000Z');
    expect(iso(NEW_YORK)).toBe('2026-11-02T14:30:00.000Z');
    // Daylight saving still applies there two days earlier.
    expect(iso(NEW_YORK, '2026-10-31')).toBe('2026-10-31T13:30:00.000Z');
  });

  it('gives a real moment for a time the clocks skip', () => {
    // New York goes from 2:00 straight to 3:00 on 8 March 2026.
    const at = combineDateAndTime('2026-03-08', '02:30', NEW_YORK);
    expect(toDateInputValue(at, NEW_YORK)).toBe('2026-03-08');
  });

  it('is undone by the values of the date and time fields', () => {
    for (const zone of [INDIA, NEW_YORK, 'Asia/Kathmandu', 'Pacific/Auckland']) {
      const at = combineDateAndTime('2026-07-04', '23:45', zone);
      expect(toDateInputValue(at, zone)).toBe('2026-07-04');
      expect(toTimeInputValue(at, zone)).toBe('23:45');
    }
  });
});

describe('optionalReminderAt', () => {
  it('returns null when date is omitted', () => {
    expect(optionalReminderAt(undefined, '09:30', INDIA)).toBeNull();
    expect(optionalReminderAt('', '14:00', INDIA)).toBeNull();
    expect(optionalReminderAt('  ', undefined, INDIA)).toBeNull();
  });

  it('defaults time to 9:30 AM when only date is set', () => {
    const at = optionalReminderAt('2026-11-01', undefined, INDIA);
    expect(at?.toISOString()).toBe('2026-11-01T04:00:00.000Z');
  });

  it('uses the provided time when date is set', () => {
    const at = optionalReminderAt('2026-11-01', '14:15', INDIA);
    expect(at?.toISOString()).toBe('2026-11-01T08:45:00.000Z');
  });
});

describe('isDueReminder', () => {
  it('is due when reminder time has passed and not fired', () => {
    const reminderAt = new Date('2026-11-01T04:00:00.000Z');
    const now = new Date('2026-11-01T04:00:01.000Z');
    expect(isDueReminder(reminderAt, now, false)).toBe(true);
  });

  it('is not due when already fired', () => {
    const reminderAt = new Date('2026-11-01T04:00:00.000Z');
    const now = new Date('2026-11-01T05:00:00.000Z');
    expect(isDueReminder(reminderAt, now, true)).toBe(false);
  });

  it('is not due before the reminder time', () => {
    const reminderAt = new Date('2026-11-01T04:00:00.000Z');
    const now = new Date('2026-11-01T03:59:59.000Z');
    expect(isDueReminder(reminderAt, now, false)).toBe(false);
  });
});

describe('isOverdueOpenReminder', () => {
  const reminderAt = new Date('2026-11-01T04:00:00.000Z');
  const after = new Date('2026-11-01T04:00:01.000Z');
  const before = new Date('2026-11-01T03:59:59.000Z');

  it('is overdue when an active card is past its reminder', () => {
    expect(isOverdueOpenReminder(reminderAt, TASK_STATUS.TODO, after)).toBe(
      true,
    );
    expect(
      isOverdueOpenReminder(reminderAt, TASK_STATUS.IN_PROGRESS, after),
    ).toBe(true);
  });

  it('is not overdue before the reminder or after the card is finished', () => {
    expect(isOverdueOpenReminder(reminderAt, TASK_STATUS.TODO, before)).toBe(
      false,
    );
    expect(
      isOverdueOpenReminder(reminderAt, TASK_STATUS.COMPLETED, after),
    ).toBe(false);
    expect(isOverdueOpenReminder(null, TASK_STATUS.TODO, after)).toBe(false);
  });
});

describe('formatReminder', () => {
  it('shows one moment on the clocks of each person', () => {
    const at = new Date('2026-11-02T04:00:00.000Z');
    expect(formatReminder(at, INDIA)).toBe('02 Nov 2026, 9:30 AM IST');
    expect(formatReminder(at, NEW_YORK)).toBe('01 Nov 2026, 11:00 PM EST');
  });
});
