import type {NextAuthConfig} from 'next-auth';
import {NextResponse} from 'next/server';
import {isPublicPath} from '@/lib/public-path';

/**
 * Edge-safe Auth.js config. Middleware imports only this file so Prisma
 * stays out of the 1 MB Edge bundle.
 */
export const authConfig = {
  trustHost: true,
  session: {strategy: 'jwt'},
  pages: {
    signIn: '/login',
  },
  providers: [],
  callbacks: {
    authorized({auth, request}) {
      const {pathname} = request.nextUrl;
      if (isPublicPath(pathname) || auth?.user) {
        return true;
      }
      const loginUrl = new URL('/login', request.nextUrl.origin);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    },
  },
} satisfies NextAuthConfig;
