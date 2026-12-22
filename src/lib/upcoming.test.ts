import {describe, expect, it} from 'vitest';
import {formatUpcomingIst, groupUpcoming} from '@/lib/upcoming';

const at = (iso: string) => new Date(`${iso}+05:30`);
const task = (id: string, iso: string | null) => ({
  id,
  reminderAt: iso ? at(iso) : null,
});

function grouped(tasks: ReturnType<typeof task>[], now: Date) {
  return groupUpcoming(tasks, now).map((group) => [
    group.key,
    group.tasks.map((t) => t.id),
  ]);
}

describe('groupUpcoming', () => {
  // A Tuesday.
  const now = at('2026-12-22T15:00:00');

  it('puts each task under its IST day, soonest first', () => {
    expect(
      grouped(
        [
          task('later', '2026-12-28T00:00:00'),
          task('saturday', '2026-12-26T09:30:00'),
          task('friday', '2026-12-25T09:30:00'),
          task('tomorrow', '2026-12-23T00:00:00'),
          task('today', '2026-12-22T23:59:00'),
          task('overdue', '2026-11-14T09:30:00'),
        ],
        now,
      ),
    ).toEqual([
      ['overdue', ['overdue']],
      ['today', ['today']],
      ['tomorrow', ['tomorrow']],
      ['week', ['friday', 'saturday']],
      ['later', ['later']],
    ]);
  });

  it('counts a reminder due this minute as overdue', () => {
    expect(grouped([task('a', '2026-12-22T15:00:00')], now)).toEqual([
      ['overdue', ['a']],
    ]);
  });

  it('keeps Monday under Tomorrow on a Sunday', () => {
    expect(
      grouped(
        [task('mon', '2026-12-28T09:30:00'), task('tue', '2026-12-29T09:30:00')],
        at('2026-12-27T10:00:00'),
      ),
    ).toEqual([
      ['tomorrow', ['mon']],
      ['later', ['tue']],
    ]);
  });

  it('leaves out tasks without a date', () => {
    expect(grouped([task('a', null)], now)).toEqual([]);
  });
});

describe('formatUpcomingIst', () => {
  it('names the day in IST', () => {
    expect(formatUpcomingIst(new Date('2026-12-26T04:00:00Z'))).toBe(
      'Saturday, 26 Dec 2026, 9:30 AM IST',
    );
  });
});
