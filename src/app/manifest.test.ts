import {existsSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import manifest from '@/app/manifest';
import {isPublicPath} from '@/lib/public-path';
import {config} from '@/middleware';

vi.mock('next-auth', () => ({default: () => ({auth: () => null})}));

const guarded = new RegExp(`^${config.matcher[0]}$`);
const needsSignIn = (path: string) => guarded.test(path) && !isPublicPath(path);

describe('home screen files', () => {
  const icons = manifest().icons!.map((icon) => icon.src);

  it('load for a phone that is not signed in', () => {
    for (const path of ['/manifest.webmanifest', '/apple-icon.png', ...icons]) {
      expect(needsSignIn(path), path).toBe(false);
    }
  });

  it('exist', () => {
    expect(existsSync('src/app/apple-icon.png')).toBe(true);
    for (const icon of icons) {
      expect(existsSync(`public${icon}`), icon).toBe(true);
    }
  });

  it('leave every private page behind the sign-in check', () => {
    for (const path of [
      '/',
      '/board',
      '/upcoming',
      '/history',
      '/notifications',
      '/settings',
    ]) {
      expect(needsSignIn(path), path).toBe(true);
    }
  });
});
