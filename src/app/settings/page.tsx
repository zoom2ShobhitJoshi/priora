import type {Metadata} from 'next';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {auth, authFlags} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {CalendarSettings} from '@/components/calendar-settings';
import {DeleteAccount} from '@/components/delete-account';
import {TimeZoneSettings} from '@/components/time-zone-settings';
import {calendarStatus} from '@/lib/calendar/sync';
import {
  DEFAULT_REMINDER_HOUR,
  DEFAULT_REMINDER_MINUTE,
} from '@/lib/constants';
import {unreadNotificationCount} from '@/lib/notifications';
import {timeZoneOptions} from '@/lib/time-zone';
import {timeZoneOf} from '@/lib/user-account';

export const metadata: Metadata = {title: 'Settings'};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?: Promise<{calendar?: string | string[]}>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const unread = await unreadNotificationCount(session.user.id);
  const calendar = await calendarStatus(session.user.id);
  const zone = await timeZoneOf(session.user.id);
  const outcome = (await searchParams)?.calendar;
  const defaultTime = `${String(DEFAULT_REMINDER_HOUR).padStart(2, '0')}:${String(DEFAULT_REMINDER_MINUTE).padStart(2, '0')}`;

  return (
    <AppShell
      active="settings"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="text-4xl text-[var(--ink)] sm:text-5xl">
          Settings
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Reminder defaults and account details for this board.
        </p>
      </div>

      <div className="space-y-4">
        <section className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]">
          <h2 className="text-xl text-[var(--ink)]">Reminders</h2>
          <div className="mt-3">
            <TimeZoneSettings options={timeZoneOptions(zone)} />
          </div>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Priora starts with the time zone of your device. If you change it,
            reminders you already set still arrive at the same moment, shown in
            the new time zone.
          </p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--muted)]">Default time</dt>
              <dd className="text-[var(--ink)]">{defaultTime}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-[var(--muted)]">
            You pick the date and time on each task. The time field pre-fills to
            9:30 AM. When a reminder fires with the app open, Priora plays a
            short chime (after any click/key on the page) and can also use the
            browser&apos;s system notification sound if you allow notifications.
          </p>
        </section>

        {authFlags.googleConfigured ? (
          <CalendarSettings
            status={calendar}
            outcome={typeof outcome === 'string' ? outcome : undefined}
          />
        ) : null}

        <section className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]">
          <h2 className="text-xl text-[var(--ink)]">On your phone</h2>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Put Priora on your home screen and open it like an app.
          </p>
          <Link
            href="/install"
            className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent)] underline"
          >
            Install on your phone
          </Link>
        </section>

        <section className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]">
          <h2 className="text-xl text-[var(--ink)]">Account</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--muted)]">Signed in as</dt>
              <dd className="text-[var(--ink)]">
                {session.user.email || session.user.name || session.user.id}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--muted)]">Google Sign-In</dt>
              <dd className="text-[var(--ink)]">
                {authFlags.googleConfigured ? 'Configured' : 'Not configured'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--muted)]">Dev sign-in</dt>
              <dd className="text-[var(--ink)]">
                {authFlags.allowDevLogin ? 'Available' : 'Disabled'}
              </dd>
            </div>
          </dl>
        </section>

        <DeleteAccount calendar={calendar !== 'off'} />
      </div>
    </AppShell>
  );
}
