import {describe, expect, it} from 'vitest';
import {istPeriodRange} from '@/lib/agent/periods';

describe('istPeriodRange', () => {
  // Wednesday 29 Oct 2026, 15:00 IST = 09:30 UTC
  const now = new Date('2026-10-29T09:30:00.000Z');

  it('returns the IST calendar day', () => {
    const range = istPeriodRange('day', now);
    expect(range.start.toISOString()).toBe('2026-10-28T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-10-29T18:29:59.999Z');
    expect(range.label).toContain('29 Oct');
  });

  it('returns the IST week Monday–Sunday', () => {
    const range = istPeriodRange('week', now);
    // Mon 26 Oct 00:00 IST
    expect(range.start.toISOString()).toBe('2026-10-25T18:30:00.000Z');
    // Sun 1 Nov 23:59:59.999 IST
    expect(range.end.toISOString()).toBe('2026-11-01T18:29:59.999Z');
    expect(range.label.toLowerCase()).toContain('week');
  });

  it('returns the IST calendar month', () => {
    const range = istPeriodRange('month', now);
    expect(range.start.toISOString()).toBe('2026-09-30T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-10-31T18:29:59.999Z');
    expect(range.label).toContain('October');
  });
});
