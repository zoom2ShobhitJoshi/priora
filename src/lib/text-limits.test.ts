import {describe, expect, it} from 'vitest';
import {fitTask, TITLE_MAX} from '@/lib/text-limits';

describe('fitTask', () => {
  it('leaves a normal task alone', () => {
    expect(fitTask('  Buy milk ', ' two ')).toEqual({
      title: 'Buy milk',
      notes: 'two',
    });
  });

  it('keeps all of a long title in the notes', () => {
    const long = 'word '.repeat(60).trim();
    const task = fitTask(long, 'extra');
    expect(task.title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(task.title.endsWith('…')).toBe(true);
    expect(task.notes).toBe(`${long}\n\nextra`);
  });

  it('does not cut an emoji in half', () => {
    const task = fitTask(`${'a'.repeat(TITLE_MAX - 2)}😀😀`);
    expect(task.title).toBe(`${'a'.repeat(TITLE_MAX - 2)}…`);
  });
});
