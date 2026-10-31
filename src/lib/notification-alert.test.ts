import {describe, expect, it} from 'vitest';
import {
  browserNotificationFromAlerts,
  shouldPlayReminderSound,
} from '@/lib/notification-alert';

describe('shouldPlayReminderSound', () => {
  it('plays only when at least one notification was created', () => {
    expect(shouldPlayReminderSound(0)).toBe(false);
    expect(shouldPlayReminderSound(1)).toBe(true);
    expect(shouldPlayReminderSound(3)).toBe(true);
  });
});

describe('browserNotificationFromAlerts', () => {
  it('returns null when there are no alerts', () => {
    expect(browserNotificationFromAlerts([])).toBeNull();
  });

  it('summarizes a single reminder', () => {
    expect(
      browserNotificationFromAlerts([{title: 'Reminder', body: 'Ship it'}]),
    ).toEqual({
      title: 'Reminder',
      body: 'Ship it',
    });
  });

  it('summarizes multiple reminders', () => {
    expect(
      browserNotificationFromAlerts([
        {title: 'Reminder', body: 'A'},
        {title: 'Reminder', body: 'B'},
      ]),
    ).toEqual({
      title: '2 reminders',
      body: 'A · B',
    });
  });
});
