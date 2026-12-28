import type {Metadata} from 'next';
import Link from 'next/link';
import {Share, SquarePlus} from 'lucide-react';
import {Logo} from '@/components/logo';

export const metadata: Metadata = {title: 'Install on your phone'};

const ICON = 'mr-1 inline h-5 w-5 align-text-bottom text-[var(--accent)]';
const CARD =
  'rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]';
const STEPS = 'mt-4 list-decimal space-y-3 pl-5';

/** Public, so the link can be sent to somebody who has not signed in yet. */
export default function InstallPage() {
  return (
    <main>
      <header className="on-hero px-5 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-10">
        <div className="mx-auto max-w-3xl">
          <Link href="/" className="inline-block rounded-3xl">
            <Logo />
          </Link>
          <h1 className="mt-6 text-4xl sm:text-5xl">Install on your phone</h1>
          <p className="mt-3 max-w-xl text-lg text-[var(--ink-soft)]">
            Put Priora on your home screen. It is free, needs no app store and
            updates by itself.
          </p>
        </div>
      </header>
      <div className="px-5 pt-8 pb-[calc(3rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl space-y-4">
          <section className={CARD}>
            <h2 className="text-xl">iPhone</h2>
            <ol className={STEPS}>
              <li>
                Open this page in <strong>Safari</strong>.
              </li>
              <li>
                Tap <Share aria-hidden className={ICON} />
                <strong>Share</strong>. If you cannot see it, tap{' '}
                <strong>•••</strong> first.
              </li>
              <li>
                Scroll down and tap <SquarePlus aria-hidden className={ICON} />
                <strong>Add to Home Screen</strong>.
              </li>
              <li>
                If you see <strong>Open as Web App</strong>, keep it on. Then tap{' '}
                <strong>Add</strong>.
              </li>
              <li>Open Priora from its new icon and sign in with Google.</li>
            </ol>
            <p className="mt-4 text-sm text-[var(--muted)]">
              You may have to sign in once more, even if you already did in
              Safari. If the Talk button does not work there, use the microphone
              on the iPhone keyboard.
            </p>
          </section>

          <section className={CARD}>
            <h2 className="text-xl">Android</h2>
            <ol className={STEPS}>
              <li>
                Open this page in <strong>Chrome</strong>.
              </li>
              <li>
                Tap <strong>⋮</strong>, then <strong>Add to Home screen</strong>{' '}
                or <strong>Install app</strong>.
              </li>
              <li>Open Priora from its new icon and sign in with Google.</li>
            </ol>
          </section>

          <p className="pt-2 text-[var(--muted)]">
            On a computer, keep using the website. Your phone and computer show
            the same board. Priora needs an internet connection, and reminders
            chime only while it is open.
          </p>
          <p>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center font-semibold text-[var(--accent)] underline"
            >
              Open Priora
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
