import type {Metadata} from 'next';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {auth, authFlags, signIn} from '@/auth';
import {Logo} from '@/components/logo';
import {Button} from '@/components/ui/button';

export const metadata: Metadata = {title: 'Sign in'};

const DELETED: Record<string, string> = {
  deleted: 'Your account and everything in it have been deleted.',
  'calendar-left':
    'Your account and everything in it have been deleted. Google did not let Priora remove its calendar, so delete “Priora” in Google Calendar yourself.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{account?: string | string[]}>;
}) {
  const session = await auth();
  if (session?.user) {
    redirect('/board');
  }
  const {account} = (await searchParams) ?? {};
  const deleted = typeof account === 'string' ? DELETED[account] : undefined;

  return (
    <div className="on-hero flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-16">
        {deleted ? (
          <p
            role="status"
            className="mb-10 max-w-[60ch] rounded-2xl bg-[var(--surface-muted)] px-5 py-4 text-[var(--ink)]"
          >
            {deleted}
          </p>
        ) : null}
        <Logo />
        <h1 className="mt-6 max-w-[11ch] text-[clamp(44px,8.2vw,104px)] leading-[.96] tracking-[-.055em]">
          Rank what matters. Move it.
        </h1>
        <p className="mt-9 max-w-[42ch] text-xl text-[var(--ink-soft)]">
          Say a task or type it, then drag it across the board. Reminders land
          in your Notifications inbox, on your own time.
        </p>
        <div aria-hidden className="mt-12 overflow-hidden">
          <svg
            className="dot-run -ml-[34px] block h-2 w-[calc(100%+34px)]"
            focusable="false"
          >
            <line
              x1="4"
              y1="4"
              x2="100%"
              y2="4"
              stroke="var(--mint)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="1 16"
            />
          </svg>
        </div>
        <div className="mt-12 w-full max-w-sm space-y-3">
          {authFlags.googleConfigured ? (
            <form
              action={async () => {
                'use server';
                await signIn('google', {redirectTo: '/board'});
              }}
            >
              <Button
                type="submit"
                variant="accent"
                className="h-14 w-full rounded-2xl text-base"
                size="lg"
              >
                Continue with Google
              </Button>
            </form>
          ) : null}

          {authFlags.allowDevLogin ? (
            <form
              action={async () => {
                'use server';
                await signIn('dev-login', {redirectTo: '/board'});
              }}
            >
              <Button
                type="submit"
                variant={authFlags.googleConfigured ? 'outline' : 'accent'}
                className="w-full"
                size="lg"
              >
                {authFlags.googleConfigured
                  ? 'Dev sign-in (local)'
                  : 'Sign in to your board'}
              </Button>
            </form>
          ) : null}

          {!authFlags.googleConfigured ? (
            <p className="text-xs text-[var(--muted)]">
              Google Sign-In appears when you set{' '}
              <code className="rounded bg-[var(--surface-muted)] px-1">
                AUTH_GOOGLE_ID
              </code>{' '}
              and{' '}
              <code className="rounded bg-[var(--surface-muted)] px-1">
                AUTH_GOOGLE_SECRET
              </code>
              .
            </p>
          ) : null}

          <p className="text-sm text-[var(--muted)]">
            <Link href="/install" className="underline">Install on your phone</Link>
            {' · '}
            <Link href="/about" className="underline">About</Link>
            {' · '}
            <Link href="/privacy" className="underline">Privacy policy</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
