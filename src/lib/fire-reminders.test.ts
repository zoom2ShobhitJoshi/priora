import {describe, expect, it} from 'vitest';
import {
  notificationForTask,
  selectDueReminderTasks,
  type ReminderTask,
} from '@/lib/fire-reminders';

const base: ReminderTask = {
  id: 't1',
  userId: 'u1',
  title: 'Ship API',
  status: 'IN_PROGRESS',
  reminderAt: new Date('2026-11-01T04:00:00.000Z'),
  reminderFiredAt: null,
};

describe('selectDueReminderTasks', () => {
  it('selects active due tasks', () => {
    const now = new Date('2026-11-01T04:01:00.000Z');
    expect(selectDueReminderTasks([base], now)).toHaveLength(1);
  });

  it('skips completed or not-required tasks', () => {
    const now = new Date('2026-11-01T04:01:00.000Z');
    const done = {...base, status: 'COMPLETED'};
    const dropped = {...base, id: 't2', status: 'NOT_REQUIRED'};
    expect(selectDueReminderTasks([done, dropped], now)).toHaveLength(0);
  });

  it('skips already fired reminders', () => {
    const now = new Date('2026-11-01T04:01:00.000Z');
    const fired = {...base, reminderFiredAt: now};
    expect(selectDueReminderTasks([fired], now)).toHaveLength(0);
  });
});

describe('notificationForTask', () => {
  it('builds a reminder notification payload', () => {
    expect(notificationForTask(base)).toEqual({
      userId: 'u1',
      taskId: 't1',
      type: 'REMINDER',
      title: 'Reminder',
      body: 'Ship API',
    });
  });
});
