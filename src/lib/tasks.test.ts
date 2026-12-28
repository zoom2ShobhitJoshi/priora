import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  queryRaw: vi.fn(),
  executeRaw: vi.fn(),
  count: vi.fn(),
}));

vi.mock('@/lib/db', () => {
  const tx = {
    task: {
      findFirst: db.findFirst,
      findMany: db.findMany,
      update: db.update,
      count: db.count,
    },
    $queryRaw: db.queryRaw,
    $executeRaw: db.executeRaw,
  };
  return {
    prisma: {
      ...tx,
      $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import {
  listHistoryPage,
  moveTask,
  moveTaskToEnd,
  parsePage,
  renameTask,
} from '@/lib/tasks';

const finishedAt = new Date('2026-11-01T04:00:00.000Z');

function savedOrder() {
  return db.executeRaw.mock.calls[0][1];
}

beforeEach(() => {
  db.findFirst
    .mockReset()
    .mockResolvedValue({id: 'a', status: 'TODO', completedAt: null});
  db.findMany
    .mockReset()
    .mockResolvedValue([{id: 'a'}, {id: 'b'}, {id: 'c'}]);
  db.update.mockReset().mockResolvedValue({});
  db.queryRaw.mockReset().mockResolvedValue([]);
  db.executeRaw.mockReset().mockResolvedValue(0);
});

describe('moveTask', () => {
  it('renumbers the whole column around the moved card', async () => {
    await moveTask('u1', 'a', 'TODO', 1);
    expect(savedOrder()).toEqual(['b', 'a', 'c']);
    expect(db.update.mock.calls[0][0].data.rank).toBe(1);
  });

  it('puts a card from another column at the top', async () => {
    db.findMany.mockResolvedValue([{id: 'x'}, {id: 'y'}]);
    await moveTask('u1', 'a', 'IN_PROGRESS', 0);
    expect(savedOrder()).toEqual(['a', 'x', 'y']);
  });

  it('keeps the completion time when reordering finished cards', async () => {
    db.findFirst.mockResolvedValue({
      id: 'a',
      status: 'COMPLETED',
      completedAt: finishedAt,
    });
    await moveTask('u1', 'a', 'COMPLETED', 2);
    expect(db.update.mock.calls[0][0].data.completedAt).toBe(finishedAt);
  });

  it('stamps a completion time when a card is finished', async () => {
    await moveTask('u1', 'a', 'COMPLETED', 0);
    expect(db.update.mock.calls[0][0].data.completedAt).toBeInstanceOf(Date);
  });

  it('writes nothing when the card is not the user’s', async () => {
    db.findFirst.mockResolvedValue(null);
    await expect(moveTask('u1', 'a', 'TODO', 0)).rejects.toThrow(
      'Task not found',
    );
    expect(db.update).not.toHaveBeenCalled();
    expect(db.executeRaw).not.toHaveBeenCalled();
  });
});

describe('moveTaskToEnd', () => {
  it('places the card last with a rank that fits the column', async () => {
    await moveTaskToEnd('u1', 'a', 'TODO');
    expect(savedOrder()).toEqual(['b', 'c', 'a']);
    expect(db.update.mock.calls[0][0].data.rank).toBe(2);
  });
});

describe('renameTask', () => {
  it('saves the trimmed title on the user\'s own task', async () => {
    await renameTask('u1', 'a', '  Call the bank ');
    expect(db.findFirst.mock.calls[0][0].where).toEqual({
      id: 'a',
      userId: 'u1',
    });
    expect(db.update.mock.calls[0][0]).toEqual({
      where: {id: 'a'},
      data: {title: 'Call the bank'},
    });
  });

  it('refuses an empty title', async () => {
    await expect(renameTask('u1', 'a', '  ')).rejects.toThrow(
      'Title is required',
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('refuses a task that is not the user\'s', async () => {
    db.findFirst.mockResolvedValue(null);
    await expect(renameTask('u1', 'a', 'New')).rejects.toThrow(
      'Task not found',
    );
    expect(db.update).not.toHaveBeenCalled();
  });
});

describe('history pages', () => {
  it('reads only the page that is asked for', async () => {
    db.count.mockResolvedValue(60);
    expect(await listHistoryPage('u1', 2)).toMatchObject({
      page: 2,
      pages: 3,
      total: 60,
    });
    expect(db.findMany.mock.calls[0][0]).toMatchObject({
      where: {userId: 'u1'},
      skip: 25,
      take: 25,
    });
  });

  it('shows the last page when the one asked for is gone', async () => {
    db.count.mockResolvedValue(25);
    expect(await listHistoryPage('u1', 2)).toMatchObject({page: 1, pages: 1});
    db.count.mockResolvedValue(0);
    expect(await listHistoryPage('u1', 9)).toMatchObject({page: 1, pages: 1});
  });

  it('reads a page number from an address', () => {
    expect(parsePage('3')).toBe(3);
    for (const raw of [undefined, '0', '-1', '1.5', 'x', '99999999', ['2']]) {
      expect(parsePage(raw)).toBe(1);
    }
  });
});
