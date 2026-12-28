import {describe, expect, it} from 'vitest';
import {FALLBACK_MS, nextCheckMs} from '@/lib/reminder-check';

describe('nextCheckMs', () => {
  it('wakes just after the next reminder', () => {
    expect(nextCheckMs(40_000)).toBe(40_250);
  });

  it('never waits longer than the fallback', () => {
    expect(nextCheckMs(null)).toBe(FALLBACK_MS);
    expect(nextCheckMs(9 * 60 * 60_000)).toBe(FALLBACK_MS);
  });

  it('does not wait a negative time', () => {
    expect(nextCheckMs(-10)).toBe(250);
  });
});
