import {PrismaAdapter} from '@auth/prisma-adapter';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import {authConfig} from '@/auth.config';
import {prisma} from '@/lib/db';
import {findAccount} from '@/lib/user-account';

const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

const allowDevLogin =
  process.env.AUTH_DEV_LOGIN === 'true' || !googleConfigured;

async function accountIsGone(userId: string): Promise<boolean> {
  try {
    return (await findAccount(userId)) === null;
  } catch {
    // The database did not answer. That is no reason to sign anybody out.
    return false;
  }
}

export const {handlers, auth, signIn, signOut} = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [
    ...(googleConfigured
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID!,
            clientSecret: process.env.AUTH_GOOGLE_SECRET!,
          }),
        ]
      : []),
    ...(allowDevLogin
      ? [
          Credentials({
            id: 'dev-login',
            name: 'Dev Login',
            credentials: {},
            async authorize() {
              const user = await prisma.user.upsert({
                where: {email: 'dev@local.test'},
                update: {name: 'Dev User'},
                create: {
                  email: 'dev@local.test',
                  name: 'Dev User',
                },
              });
              return {
                id: user.id,
                email: user.email,
                name: user.name,
                image: user.image,
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({token, user}) {
      if (user?.id) {
        token.sub = user.id;
        return token;
      }
      // Signs out the other devices of a deleted account.
      return token.sub && (await accountIsGone(token.sub)) ? null : token;
    },
    async session({session, token}) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});

export const authFlags = {
  googleConfigured,
  allowDevLogin,
};
