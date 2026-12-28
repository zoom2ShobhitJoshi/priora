import {beforeEach, describe, expect, it, vi} from 'vitest';

const usage = vi.hoisted(() => ({upsert: vi.fn(), deleteMany: vi.fn()}));
vi.mock('@/lib/db', () => ({prisma: {usage}}));

import {mayUseAi, withinLimit} from '@/lib/usage';

beforeEach(() => {
  usage.upsert.mockReset().mockResolvedValue({count: 2});
  usage.deleteMany.mockReset().mockResolvedValue({count: 0});
});

describe('usage limits', () => {
  it('allows the last use and refuses the one after it', async () => {
    usage.upsert.mockResolvedValue({count: 20});
    expect(await withinLimit('u1', 'ai-minute')).toBe(true);
    usage.upsert.mockResolvedValue({count: 21});
    expect(await withinLimit('u1', 'ai-minute')).toBe(false);
  });

  it('counts each minute apart and clears the earlier ones', async () => {
    usage.upsert.mockResolvedValue({count: 1});
    await withinLimit('u1', 'ai-minute', new Date('2026-12-28T10:15:42.000Z'));
    const windowStart = new Date('2026-12-28T10:15:00.000Z');
    expect(usage.upsert.mock.calls[0][0].create.windowStart).toEqual(windowStart);
    expect(usage.deleteMany).toHaveBeenCalledWith({
      where: {userId: 'u1', kind: 'ai-minute', windowStart: {lt: windowStart}},
    });
  });

  it('stops the AI when the day is used up', async () => {
    usage.upsert
      .mockResolvedValueOnce({count: 3})
      .mockResolvedValueOnce({count: 201});
    expect(await mayUseAi('u1')).toBe(false);
  });

  it('stops the AI when uses cannot be counted', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    usage.upsert.mockRejectedValue(new Error('no table'));
    expect(await mayUseAi('u1')).toBe(false);
    log.mockRestore();
  });
});
