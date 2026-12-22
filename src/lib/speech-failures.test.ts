import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
  count: vi.fn(),
  deleteMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/lib/db', () => ({prisma: {speechFailure: db}}));

import {recordSpeechFailure} from '@/lib/speech-failures';

const now = new Date('2026-12-22T10:00:00.000Z');

beforeEach(() => {
  db.count.mockReset().mockResolvedValue(0);
  db.deleteMany.mockReset().mockResolvedValue({count: 0});
  db.create.mockReset().mockResolvedValue({});
});

describe('recordSpeechFailure', () => {
  it('saves the reason, screen and browser for that person', async () => {
    const saved = await recordSpeechFailure(
      'u1',
      {reason: 'network', screen: 'board', detail: 'network', homeScreen: true},
      'Sample browser',
      now,
    );
    expect(saved).toBe(true);
    expect(db.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        reason: 'network',
        screen: 'board',
        detail: 'network',
        browser: 'Sample browser',
        homeScreen: true,
      },
    });
  });

  it('drops a reason or screen it does not know', async () => {
    await recordSpeechFailure('u1', {reason: 'x', screen: 'board'}, '', now);
    await recordSpeechFailure('u1', {reason: 'network', screen: 'x'}, '', now);
    expect(db.create).not.toHaveBeenCalled();
  });

  it('shortens long values', async () => {
    await recordSpeechFailure(
      'u1',
      {reason: 'other', screen: 'chat', detail: 'd'.repeat(500)},
      'b'.repeat(900),
      now,
    );
    const {data} = db.create.mock.calls[0][0];
    expect(data.detail).toHaveLength(100);
    expect(data.browser).toHaveLength(300);
  });

  it('stops saving after 50 in a day', async () => {
    db.count.mockResolvedValue(50);
    const report = {reason: 'network', screen: 'board'};
    expect(await recordSpeechFailure('u1', report, '', now)).toBe(false);
    expect(db.create).not.toHaveBeenCalled();
  });

  it("removes only that person's entries older than 90 days", async () => {
    await recordSpeechFailure('u1', {reason: 'other', screen: 'chat'}, '', now);
    expect(db.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        createdAt: {lt: new Date('2026-09-23T10:00:00.000Z')},
      },
    });
  });
});
