import type {Metadata} from 'next';
import Link from 'next/link';
import {Logo} from '@/components/logo';

export const metadata: Metadata = {title: 'About'};

const FEATURES: Array<[string, string]> = [
  ['Rank your work', 'Drag tasks across a board and keep the most important one on top.'],
  ['Say it or type it', 'Add, rename and move tasks by voice or by keyboard.'],
  ['Get reminded', 'Pick a date and time. Reminders arrive in your Notifications inbox, on your own time.'],
  ['Look ahead and back', 'See what is due next, and a history of what you finished.'],
];

/** The public home page that Google links to on its sign-in screen. */
export default function AboutPage() {
  return (
    <main>
      <header className="on-hero px-5 pt-[calc(4rem+env(safe-area-inset-top))] pb-16">
        <div className="mx-auto max-w-4xl">
          <Logo />
          <h1 className="mt-6 max-w-[11ch] text-[clamp(40px,7vw,76px)] leading-none tracking-[-.05em]">
            Rank what matters. Move it.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-[var(--ink-soft)]">
            Priora is a personal priority board. It keeps your tasks in order,
            shows what is due next and reminds you on time.
          </p>
          <Link
            href="/login"
            className="mt-8 inline-flex min-h-12 items-center rounded-2xl bg-[var(--button)] px-6 font-semibold text-[var(--on-button)] hover:opacity-90"
          >
            Sign in
          </Link>
        </div>
      </header>
      <div className="px-5 py-12">
        <div className="mx-auto max-w-4xl">
          <ul className="grid gap-4 md:grid-cols-2">
            {FEATURES.map(([title, text]) => (
              <li
                key={title}
                className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]"
              >
                <h2 className="text-xl">{title}</h2>
                <p className="mt-2 text-[var(--muted)]">{text}</p>
              </li>
            ))}
          </ul>
          <h2 className="mt-12 text-2xl">
            Why it asks you to sign in with Google
          </h2>
          <p className="mt-3 max-w-2xl text-[var(--muted)]">
            Priora uses your Google account to know who you are, so that your
            board opens for you and for no other user. It receives your name,
            email address and profile picture. It cannot read your Gmail or Drive.
            If you choose to connect Google Calendar in Settings, Priora adds your
            reminders to a calendar of its own and cannot see your other ones.
          </p>
          <p className="mt-6">
            <Link
              href="/privacy"
              className="font-semibold text-[var(--accent)] underline"
            >
              Privacy policy
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
