import {Prisma} from '@prisma/client';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const calls = vi.hoisted(() => ({
  disconnect: vi.fn(),
  findUser: vi.fn(),
  deleteUser: vi.fn(),
  deleteTokens: vi.fn(),
}));
vi.mock('@/lib/calendar/sync', () => ({disconnectCalendar: calls.disconnect}));
vi.mock('@/lib/db', () => {
  const tx = {
    user: {findUnique: calls.findUser, deleteMany: calls.deleteUser},
    verificationToken: {deleteMany: calls.deleteTokens},
  };
  return {prisma: {$transaction: (fn: (t: typeof tx) => unknown) => fn(tx)}};
});

import {deleteAccount} from '@/lib/delete-account';

beforeEach(() => {
  calls.disconnect.mockReset().mockResolvedValue('removed');
  calls.findUser.mockReset().mockResolvedValue({email: 'a@example.test'});
  calls.deleteUser.mockReset().mockResolvedValue({count: 1});
  calls.deleteTokens.mockReset().mockResolvedValue({count: 0});
});

describe('deleteAccount', () => {
  it('removes the calendar before the key to it is gone', async () => {
    expect(await deleteAccount('u1')).toBe('deleted');
    expect(calls.disconnect.mock.invocationCallOrder[0]).toBeLessThan(
      calls.deleteUser.mock.invocationCallOrder[0],
    );
    expect(calls.deleteUser).toHaveBeenCalledWith({where: {id: 'u1'}});
    expect(calls.deleteTokens).toHaveBeenCalledWith({
      where: {identifier: 'a@example.test'},
    });
  });

  it.each(['retry', 'left'])(
    'still deletes everything here when Google says %s',
    async (answer) => {
      calls.disconnect.mockResolvedValue(answer);
      expect(await deleteAccount('u1')).toBe('calendar-left');
      expect(calls.deleteUser).toHaveBeenCalled();
    },
  );

  it('has no table that would keep a person\'s rows', () => {
    const notAboutAPerson = ['User', 'VerificationToken', 'ErrorReport'];
    const kept = Prisma.dmmf.datamodel.models
      .filter((model) => !notAboutAPerson.includes(model.name))
      .filter(
        (model) =>
          !model.fields.some(
            (field) =>
              field.type === 'User' &&
              field.isRequired &&
              field.relationOnDelete === 'Cascade',
          ),
      )
      .map((model) => model.name);
    expect(kept).toEqual([]);
  });
});
