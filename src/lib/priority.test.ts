import {describe, expect, it} from 'vitest';
import {TASK_STATUS} from '@/lib/constants';
import {parsePriority, statusAfterTick} from '@/lib/priority';

describe('parsePriority', () => {
  it('defaults missing or unknown values to medium', () => {
    expect(parsePriority(undefined)).toBe('MEDIUM');
    expect(parsePriority('')).toBe('MEDIUM');
    expect(parsePriority('urgent')).toBe('MEDIUM');
  });

  it('accepts the three priorities', () => {
    expect(parsePriority('HIGH')).toBe('HIGH');
    expect(parsePriority('medium')).toBe('MEDIUM');
    expect(parsePriority('low')).toBe('LOW');
  });
});

describe('statusAfterTick', () => {
  it('sends active cards to completed', () => {
    expect(statusAfterTick(TASK_STATUS.TODO)).toBe(TASK_STATUS.COMPLETED);
    expect(statusAfterTick(TASK_STATUS.IN_PROGRESS)).toBe(
      TASK_STATUS.COMPLETED,
    );
  });

  it('sends a completed card back to todo', () => {
    expect(statusAfterTick(TASK_STATUS.COMPLETED)).toBe(TASK_STATUS.TODO);
  });
});
