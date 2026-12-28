import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/lib/db', () => {
  const tx = {
    task: {updateMany: db.updateMany},
    notification: {create: db.create},
  };
  return {
    prisma: {
      task: {findMany: db.findMany},
      $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import {processDueReminders} from '@/lib/notifications';

const now = new Date('2026-11-01T04:01:00.000Z');

const dueTask = {
  id: 't1',
  userId: 'u1',
  title: 'Ship API',
  status: 'TODO',
  reminderAt: new Date('2026-11-01T04:00:00.000Z'),
  reminderFiredAt: null,
};

beforeEach(() => {
  db.findMany.mockReset().mockResolvedValue([dueTask]);
  db.updateMany.mockReset().mockResolvedValue({count: 1});
  db.create.mockReset().mockResolvedValue({});
});

describe('processDueReminders', () => {
  it('limits the scan to one user when userId is given', async () => {
    await processDueReminders(now, {userId: 'u1'});
    expect(db.findMany.mock.calls[0][0].where.userId).toBe('u1');
  });

  it('scans every user when no userId is given', async () => {
    await processDueReminders(now);
    expect(db.findMany.mock.calls[0][0].where).not.toHaveProperty('userId');
  });

  it('claims the reminder before creating its notification', async () => {
    const result = await processDueReminders(now, {userId: 'u1'});
    expect(db.updateMany).toHaveBeenCalledWith({
      where: {id: 't1', reminderAt: dueTask.reminderAt, reminderFiredAt: null},
      data: {reminderFiredAt: now},
    });
    expect(db.create).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({created: 1, alerts: [{body: 'Ship API'}]});
  });

  it('does not fire a reminder that was moved just before', async () => {
    const beforeFiring = vi.fn(async () => {
      db.findMany.mockResolvedValue([]);
    });
    const result = await processDueReminders(now, {userId: 'u1', beforeFiring});
    expect(beforeFiring).toHaveBeenCalledWith(['t1']);
    expect(result.created).toBe(0);
  });

  it('skips a reminder another sweep already claimed', async () => {
    db.updateMany.mockResolvedValue({count: 0});
    const result = await processDueReminders(now, {userId: 'u1'});
    expect(db.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({created: 0, alerts: []});
  });
});
