import {describe, expect, it} from 'vitest';
import {TASK_STATUS} from '@/lib/constants';
import {
  combineIstDateAndTime,
  defaultReminderAtForDate,
  formatReminderIst,
  isDueReminder,
  isOverdueOpenReminder,
  optionalReminderAt,
  reminderAtFromIstParts,
} from '@/lib/reminder-time';

describe('reminderAtFromIstParts', () => {
  it('defaults to 9:30 AM IST', () => {
    const at = reminderAtFromIstParts(2026, 11, 1);
    // 09:30 IST = 04:00 UTC
    expect(at.toISOString()).toBe('2026-11-01T04:00:00.000Z');
  });

  it('accepts a custom IST time', () => {
    const at = reminderAtFromIstParts(2026, 11, 1, 14, 15);
    // 14:15 IST = 08:45 UTC
    expect(at.toISOString()).toBe('2026-11-01T08:45:00.000Z');
  });
});

describe('defaultReminderAtForDate', () => {
  it('builds 9:30 IST from an ISO date string', () => {
    const at = defaultReminderAtForDate('2026-11-02');
    expect(at.toISOString()).toBe('2026-11-02T04:00:00.000Z');
  });
});

describe('combineIstDateAndTime', () => {
  it('combines user-selected date and time in IST', () => {
    const at = combineIstDateAndTime('2026-11-01', '09:30');
    expect(at.toISOString()).toBe('2026-11-01T04:00:00.000Z');
  });
});

describe('optionalReminderAt', () => {
  it('returns null when date is omitted', () => {
    expect(optionalReminderAt(undefined, '09:30')).toBeNull();
    expect(optionalReminderAt('', '14:00')).toBeNull();
    expect(optionalReminderAt('  ', undefined)).toBeNull();
  });

  it('defaults time to 9:30 AM IST when only date is set', () => {
    const at = optionalReminderAt('2026-11-01');
    expect(at?.toISOString()).toBe('2026-11-01T04:00:00.000Z');
  });

  it('uses the provided IST time when date is set', () => {
    const at = optionalReminderAt('2026-11-01', '14:15');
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

describe('formatReminderIst', () => {
  it('formats in IST with label', () => {
    const at = reminderAtFromIstParts(2026, 11, 1);
    expect(formatReminderIst(at)).toContain('IST');
    expect(formatReminderIst(at)).toContain('9:30');
  });
});
