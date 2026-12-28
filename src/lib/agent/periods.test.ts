import {describe, expect, it} from 'vitest';
import {periodRange} from '@/lib/agent/periods';

describe('periodRange', () => {
  // Wednesday 29 Oct 2026, 15:00 IST = 09:30 UTC
  const now = {now: new Date('2026-10-29T09:30:00.000Z'), zone: 'Asia/Kolkata'};

  it('returns the IST calendar day', () => {
    const range = periodRange('day', now);
    expect(range.start.toISOString()).toBe('2026-10-28T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-10-29T18:29:59.999Z');
    expect(range.label).toContain('29 Oct');
  });

  it('returns the IST week Monday–Sunday', () => {
    const range = periodRange('week', now);
    // Mon 26 Oct 00:00 IST
    expect(range.start.toISOString()).toBe('2026-10-25T18:30:00.000Z');
    // Sun 1 Nov 23:59:59.999 IST
    expect(range.end.toISOString()).toBe('2026-11-01T18:29:59.999Z');
    expect(range.label.toLowerCase()).toContain('week');
  });

  it('returns the IST calendar month', () => {
    const range = periodRange('month', now);
    expect(range.start.toISOString()).toBe('2026-09-30T18:30:00.000Z');
    expect(range.end.toISOString()).toBe('2026-10-31T18:29:59.999Z');
    expect(range.label).toContain('October');
  });

  it('follows the time zone of the person', () => {
    // Still Wednesday evening in Los Angeles.
    const clock = {
      now: new Date('2026-10-29T04:00:00.000Z'),
      zone: 'America/Los_Angeles',
    };
    const day = periodRange('day', clock);
    expect(day.start.toISOString()).toBe('2026-10-28T07:00:00.000Z');
    expect(day.label).toBe('28 Oct 2026 (PDT)');
    // The clocks go back on Sunday, so this week lasts 169 hours.
    const week = periodRange('week', clock);
    expect(week.start.toISOString()).toBe('2026-10-26T07:00:00.000Z');
    expect(week.end.toISOString()).toBe('2026-11-02T07:59:59.999Z');
  });
});
