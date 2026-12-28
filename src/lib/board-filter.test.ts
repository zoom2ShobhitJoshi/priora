import {describe, expect, it} from 'vitest';
import {
  BOARD_LIMIT_OPTIONS,
  BOARD_PERIOD_OPTIONS,
  activityDateForBoardTask,
  filterTasksForBoard,
  filterTasksForBoardDetailed,
  parseBoardFilter,
} from '@/lib/board-filter';
import {TASK_STATUS} from '@/lib/constants';

const now = {
  now: new Date('2026-10-29T09:30:00.000Z'), // Wed 15:00 in India
  zone: 'Asia/Kolkata',
};

function task(
  overrides: Partial<{
    id: string;
    status: string;
    rank: number;
    priority: string;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
  }>,
) {
  return {
    id: 't1',
    title: 'Task',
    notes: null,
    status: TASK_STATUS.TODO,
    rank: 0,
    reminderAt: null,
    reminderFiredAt: null,
    createdAt: new Date('2026-10-01T00:00:00.000Z'),
    updatedAt: new Date('2026-10-01T00:00:00.000Z'),
    completedAt: null as Date | null,
    ...overrides,
  };
}

describe('parseBoardFilter', () => {
  it('defaults to all period, all priorities, and 25 per column', () => {
    expect(parseBoardFilter(null)).toEqual({
      period: 'all',
      limit: 25,
      priority: 'all',
    });
    expect(parseBoardFilter({})).toEqual({
      period: 'all',
      limit: 25,
      priority: 'all',
    });
  });

  it('accepts known period and limit values', () => {
    expect(parseBoardFilter({period: 'week', limit: 10})).toEqual({
      period: 'week',
      limit: 10,
      priority: 'all',
    });
    expect(parseBoardFilter({period: 'month', limit: 'all', priority: 'LOW'})).toEqual({
      period: 'month',
      limit: 'all',
      priority: 'LOW',
    });
  });

  it('exposes option lists for the UI', () => {
    expect(BOARD_PERIOD_OPTIONS.map((o) => o.value)).toEqual([
      'all',
      'day',
      'week',
      'month',
    ]);
    expect(BOARD_LIMIT_OPTIONS.map((o) => o.value)).toEqual([
      10,
      25,
      50,
      'all',
    ]);
  });
});

describe('activityDateForBoardTask', () => {
  it('uses completedAt for completed tasks when present', () => {
    const completedAt = new Date('2026-10-28T10:00:00.000Z');
    expect(
      activityDateForBoardTask(
        task({
          status: TASK_STATUS.COMPLETED,
          completedAt,
          updatedAt: new Date('2026-10-01T00:00:00.000Z'),
        }),
      )?.toISOString(),
    ).toBe(completedAt.toISOString());
  });

  it('uses updatedAt for active tasks', () => {
    const updatedAt = new Date('2026-10-27T12:00:00.000Z');
    expect(activityDateForBoardTask(task({updatedAt}))?.toISOString()).toBe(
      updatedAt.toISOString(),
    );
  });
});

describe('filterTasksForBoard', () => {
  it('keeps all tasks when period is all and limit is all', () => {
    const tasks = [
      task({id: 'a', rank: 0}),
      task({
        id: 'b',
        rank: 1,
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
      }),
    ];
    expect(
      filterTasksForBoard(tasks, {period: 'all', limit: 'all'}, now).map(
        (t) => t.id,
      ),
    ).toEqual(['a', 'b']);
  });

  it('filters by this week activity and limits per column', () => {
    const tasks = [
      task({
        id: 'old-todo',
        status: TASK_STATUS.TODO,
        rank: 0,
        updatedAt: new Date('2026-10-01T00:00:00.000Z'),
      }),
      task({
        id: 'new-todo-1',
        status: TASK_STATUS.TODO,
        rank: 0,
        updatedAt: new Date('2026-10-28T00:00:00.000Z'),
      }),
      task({
        id: 'new-todo-2',
        status: TASK_STATUS.TODO,
        rank: 1,
        updatedAt: new Date('2026-10-27T00:00:00.000Z'),
      }),
      task({
        id: 'done',
        status: TASK_STATUS.COMPLETED,
        rank: 0,
        completedAt: new Date('2026-10-28T08:00:00.000Z'),
        updatedAt: new Date('2026-10-28T08:00:00.000Z'),
      }),
    ];

    const filtered = filterTasksForBoard(
      tasks,
      {period: 'week', limit: 1},
      now,
    );
    expect(filtered.map((t) => t.id)).toEqual(['new-todo-1', 'done']);
  });

  it('reports hidden counts per status', () => {
    const tasks = [
      task({id: 'a', rank: 0, updatedAt: now.now}),
      task({id: 'b', rank: 1, updatedAt: now.now}),
      task({id: 'c', rank: 2, updatedAt: now.now}),
    ];
    const {visible, hiddenByStatus} = filterTasksForBoardDetailed(
      tasks,
      {period: 'all', limit: 1},
      now,
    );
    expect(visible.map((t) => t.id)).toEqual(['a']);
    expect(hiddenByStatus.TODO).toBe(2);
  });

  it('keeps only the selected priority', () => {
    const tasks = [
      task({id: 'high', rank: 0, priority: 'HIGH', updatedAt: now.now}),
      task({id: 'medium', rank: 1, priority: 'MEDIUM', updatedAt: now.now}),
      task({id: 'low', rank: 2, priority: 'LOW', updatedAt: now.now}),
    ];
    expect(
      filterTasksForBoard(
        tasks,
        {period: 'all', limit: 'all', priority: 'HIGH'},
        now,
      ).map((t) => t.id),
    ).toEqual(['high']);
  });
});
