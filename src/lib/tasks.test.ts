import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  queryRaw: vi.fn(),
  executeRaw: vi.fn(),
}));

vi.mock('@/lib/db', () => {
  const tx = {
    task: {
      findFirst: db.findFirst,
      findMany: db.findMany,
      update: db.update,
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

import {moveTask, moveTaskToEnd, renameTask} from '@/lib/tasks';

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
