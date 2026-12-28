import {beforeEach, describe, expect, it, vi} from 'vitest';

const errorReport = vi.hoisted(() => ({upsert: vi.fn(), deleteMany: vi.fn()}));
vi.mock('@/lib/db', () => ({prisma: {errorReport}}));

import {describeError, placeOf, recordError} from '@/lib/error-reports';

const saved = (call = 0) => errorReport.upsert.mock.calls[call][0].create;

beforeEach(() => {
  errorReport.upsert.mockReset().mockResolvedValue({times: 2});
  errorReport.deleteMany.mockReset().mockResolvedValue({count: 0});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('error reports', () => {
  it('leave the query and ids out of the place', () => {
    expect(placeOf('/settings?calendar=failed')).toBe('/settings');
    expect(placeOf('/task/cmy1a9k3y0001xpw9bmsgiruc')).toBe('/task/[id]');
    expect(placeOf('/notifications')).toBe('/notifications');
  });

  it('keep a message about the code', async () => {
    await recordError(describeError(new TypeError('x is null'), 'server', '/board'));
    expect(saved()).toMatchObject({name: 'TypeError', message: 'x is null'});
  });

  it('drop a message that could hold what a person typed', async () => {
    const error = Object.assign(new Error('title: Call the doctor'), {
      code: 'P2024',
    });
    await recordError(describeError(error, 'server', '/board'));
    expect(saved()).toMatchObject({name: 'Error P2024', message: null});
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      'doctor',
    );
  });

  it('count the same fault in one row', async () => {
    const fault = {source: 'browser', name: 'TypeError', place: '/board'} as const;
    await recordError(fault);
    await recordError(fault);
    await recordError({...fault, place: '/history'});
    expect(saved(0).id).toBe(saved(1).id);
    expect(saved(2).id).not.toBe(saved(0).id);
  });

  it('never throw', async () => {
    errorReport.upsert.mockRejectedValue(new Error('no table'));
    await expect(
      recordError({source: 'server', name: 'Error', place: '/'}),
    ).resolves.toBeUndefined();
  });
});
