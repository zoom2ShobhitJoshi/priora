import type {Metadata} from 'next';
import Link from 'next/link';

export const metadata: Metadata = {title: 'Privacy policy'};

const SECTIONS: Array<[string, string]> = [
  [
    'What is stored',
    'Your name, email address, profile picture, time zone, Google account number and the sign-in tokens Google issues; your tasks, notes, reminders and notifications; how many times you used the AI that day; and, when the microphone fails, the reason and your browser type, never what you said. When a page breaks, the kind of fault and the page are saved without your name.',
  ],
  [
    'What it is used for',
    'Only to run your board. It is not sold, used for advertising or shared with other people who use the app.',
  ],
  [
    'Who can see it',
    'Each Google account has its own separate board, and other people cannot open yours. The person who runs this app can reach the database in order to maintain it.',
  ],
  [
    'Voice',
    'Your browser turns speech into text, and may use its maker’s service to do so. The text, with the titles of up to 60 of your tasks, may then be sent to Google Gemini to work out what you meant. Priora does not store recordings.',
  ],
  [
    'Google Calendar',
    'Only if you connect it in Settings. Priora then makes its own calendar in your Google account and sends it the titles and times of your open tasks that have reminders. It reads that calendar to notice reminders you moved, and cannot see your other calendars. It stores an encrypted key to that calendar, the titles and times it last sent, and the reason when something fails. Disconnecting in Settings removes the calendar and deletes the key, titles and times. To also take Priora off your Google Account’s list of connected apps, remove it there. If Google no longer lets Priora in, you delete the calendar yourself in Google Calendar.',
  ],
  [
    'Services it relies on',
    'Google handles sign-in, and your Priora calendar if you connect it. Neon stores the database. Vercel runs the app and counts page visits.',
  ],
  [
    'Deleting your data',
    'You can delete any task yourself; notifications it already sent stay in your inbox. Delete account, in Settings, removes your account and everything stored about you at once, and takes the Priora calendar out of your Google account. Nothing is kept in the app. Neon, which stores the database, can restore a recent moment for a short time in case of a fault, and that copy then expires by itself.',
  ],
];

/** Public, because Google links to it before anybody signs in. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-14">
      {/* Behind the iPhone's white clock. It has no height on a computer. */}
      <div
        aria-hidden
        className="on-hero fixed inset-x-0 top-0 h-[env(safe-area-inset-top)]"
      />
      <Link href="/about" className="font-bold">
        Priora
      </Link>
      <h1 className="mt-6 text-4xl">Privacy policy</h1>
      {SECTIONS.map(([heading, text]) => (
        <section key={heading} className="mt-8">
          <h2 className="text-xl">{heading}</h2>
          <p className="mt-2 text-[var(--muted)]">{text}</p>
        </section>
      ))}
      <p className="mt-10 text-sm text-[var(--muted)]">
        Last updated 28 December 2026
      </p>
    </main>
  );
}
