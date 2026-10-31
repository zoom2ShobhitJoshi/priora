import {describe, expect, it} from 'vitest';
import {nextUnreadCount} from '@/lib/notification-live-count';

describe('nextUnreadCount', () => {
  it('adds newly created reminders to the badge count', () => {
    expect(nextUnreadCount(0, 1)).toBe(1);
    expect(nextUnreadCount(2, 3)).toBe(5);
  });

  it('does not change when nothing was created', () => {
    expect(nextUnreadCount(4, 0)).toBe(4);
  });
});
