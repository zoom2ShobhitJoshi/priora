import {redirect} from 'next/navigation';
import {auth, authFlags, signIn} from '@/auth';
import {Button} from '@/components/ui/button';

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect('/board');
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(232,109,74,0.18),_transparent_55%),linear-gradient(160deg,#f3efe6_0%,#d9e5e3_45%,#c5d5d8_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(rgba(11,61,74,0.12)_1px,transparent_1px)] [background-size:18px_18px]"
      />

      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-6 py-16">
        <p className="font-[family-name:var(--font-display)] text-5xl leading-none tracking-tight text-[var(--ink)] sm:text-6xl">
          Priora
        </p>
        <h1 className="mt-5 text-2xl font-medium text-[var(--ink)] sm:text-3xl">
          Rank what matters. Move it across the board.
        </h1>
        <p className="mt-3 max-w-md text-[var(--ink-soft)]">
          A personal priority board with Todo, In Progress, and Completed —
          plus IST reminders that land in your Notifications inbox.
        </p>

        <div className="mt-10 space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/90 p-6 shadow-sm backdrop-blur">
          {authFlags.googleConfigured ? (
            <form
              action={async () => {
                'use server';
                await signIn('google', {redirectTo: '/board'});
              }}
            >
              <Button type="submit" className="w-full" size="lg">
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
        </div>
      </main>
    </div>
  );
}
