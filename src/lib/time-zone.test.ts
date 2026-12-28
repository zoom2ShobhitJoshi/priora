import {describe, expect, it} from 'vitest';
import {
  addDays,
  dayIn,
  endOfDay,
  parseTimeZone,
  startOfDay,
  timeZoneOptions,
  zoneLabel,
} from '@/lib/time-zone';

describe('parseTimeZone', () => {
  it('accepts real time zones and the old name for India', () => {
    expect(parseTimeZone('America/Argentina/Buenos_Aires')).toBe(
      'America/Argentina/Buenos_Aires',
    );
    expect(parseTimeZone('UTC')).toBe('UTC');
    expect(parseTimeZone('Asia/Calcutta')).toBe('Asia/Kolkata');
  });

  it.each(['', 'Mars/Base', '+05:30', 'Europe/Paris; DROP', null, 5, 'constructor'])(
    'refuses %s',
    (raw) => {
      expect(parseTimeZone(raw)).toBeNull();
    },
  );
});

describe('timeZoneOptions', () => {
  it('lists each zone once, with the current one', () => {
    const options = timeZoneOptions('Asia/Kolkata');
    expect(options).toContain('Asia/Kolkata');
    expect(options).not.toContain('Asia/Calcutta');
    expect(new Set(options).size).toBe(options.length);
    expect(timeZoneOptions('US/Pacific')).toContain('US/Pacific');
  });

  it('offers only zones that can be saved', () => {
    const options = timeZoneOptions('UTC');
    expect(options.filter((name) => parseTimeZone(name) !== name)).toEqual([]);
  });
});

describe('days', () => {
  it('follow the calendar of the time zone', () => {
    const now = new Date('2026-12-31T20:00:00Z');
    expect(dayIn({now, zone: 'Asia/Kolkata'})).toBe('2027-01-01');
    expect(dayIn({now, zone: 'America/New_York'})).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('may last 23 or 25 hours', () => {
    const hours = (day: string) =>
      (endOfDay(day, 'Europe/London').getTime() +
        1 -
        startOfDay(day, 'Europe/London').getTime()) /
      3_600_000;
    expect(hours('2026-03-29')).toBe(23);
    expect(hours('2026-06-01')).toBe(24);
    expect(hours('2026-10-25')).toBe(25);
  });
});

describe('zoneLabel', () => {
  it('changes with daylight saving', () => {
    const summer = new Date('2026-07-01T12:00:00Z');
    const winter = new Date('2026-12-01T12:00:00Z');
    expect(zoneLabel(summer, 'America/New_York')).toBe('EDT');
    expect(zoneLabel(winter, 'America/New_York')).toBe('EST');
    expect(zoneLabel(winter, 'Asia/Kolkata')).toBe('IST');
  });
});
