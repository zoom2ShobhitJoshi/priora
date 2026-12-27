import {describe, expect, it} from 'vitest';
import {isPublicPath} from '@/lib/public-path';

describe('isPublicPath', () => {
  it('allows login, auth callbacks, and cron', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/api/auth/callback/google')).toBe(true);
    expect(isPublicPath('/api/cron/reminders')).toBe(true);
  });

  it('allows the pages Google opens to check the app', () => {
    expect(isPublicPath('/about')).toBe(true);
    expect(isPublicPath('/privacy')).toBe(true);
    expect(isPublicPath('/google6ab324d7497837b8.html')).toBe(true);
  });

  it('allows the install page and the home screen manifest', () => {
    expect(isPublicPath('/install')).toBe(true);
    expect(isPublicPath('/manifest.webmanifest')).toBe(true);
  });

  it('protects the board and other app routes', () => {
    expect(isPublicPath('/board')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
    expect(isPublicPath('/notifications')).toBe(false);
  });
});
