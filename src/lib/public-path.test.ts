import {describe, expect, it} from 'vitest';
import {isPublicPath} from '@/lib/public-path';

describe('isPublicPath', () => {
  it('allows login, auth callbacks, and cron', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/api/auth/callback/google')).toBe(true);
    expect(isPublicPath('/api/cron/reminders')).toBe(true);
  });

  it('protects the board and other app routes', () => {
    expect(isPublicPath('/board')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
    expect(isPublicPath('/notifications')).toBe(false);
  });
});
