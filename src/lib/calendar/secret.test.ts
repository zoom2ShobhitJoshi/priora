import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {seal, unseal} from './secret';

describe('calendar token', () => {
  beforeEach(() => vi.stubEnv('AUTH_SECRET', 'test-secret'));
  afterEach(() => vi.unstubAllEnvs());

  it('is unreadable when stored and opens again', () => {
    const sealed = seal('refresh-token');
    expect(sealed).not.toContain('refresh-token');
    expect(seal('refresh-token')).not.toBe(sealed);
    expect(unseal(sealed)).toBe('refresh-token');
  });

  it('does not open when changed or under another secret', () => {
    const sealed = seal('refresh-token');
    const raw = Buffer.from(sealed, 'base64url');
    raw[raw.length - 1] ^= 1;
    expect(unseal(raw.toString('base64url'))).toBeNull();
    expect(unseal('nonsense')).toBeNull();
    vi.stubEnv('AUTH_SECRET', 'another-secret');
    expect(unseal(sealed)).toBeNull();
  });
});
