'use client';

import {useState} from 'react';
import {disconnectCalendarAction} from '@/app/actions/calendar';
import {Button} from '@/components/ui/button';
import type {CalendarStatus, DisconnectResult} from '@/lib/calendar/sync';

const DISCONNECT_FAILED =
  'Still connected. Check your connection and try again.';

const OUTCOMES: Record<string, string> = {
  connected: 'Connected. Your upcoming reminders are being added.',
  replaced:
    'Connected. If an older Priora calendar is still in Google Calendar, delete it there so you are not reminded twice.',
  cancelled: 'Google Calendar was not connected.',
  permission:
    'Priora needs the calendar permission to add reminders. Connect again and leave its box ticked.',
  failed: 'Google Calendar could not be connected. Try again.',
};

/** These say that something did not work, so they are shown as errors. */
const PROBLEMS = new Set([
  OUTCOMES.permission,
  OUTCOMES.failed,
  DISCONNECT_FAILED,
]);

const DISCONNECTED: Record<DisconnectResult, string> = {
  removed: 'Disconnected. The Priora calendar was removed.',
  left: 'Disconnected. If the Priora calendar is still in Google Calendar, delete it there.',
  retry:
    'Google did not answer, so the calendar is still connected. Try again in a minute.',
};

export function CalendarSettings({
  status,
  outcome,
}: {
  status: CalendarStatus;
  outcome?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(outcome ? OUTCOMES[outcome] : undefined);

  const problem =
    message !== undefined &&
    (PROBLEMS.has(message) || message === DISCONNECTED.retry);

  async function disconnect() {
    setPending(true);
    try {
      setMessage(DISCONNECTED[await disconnectCalendarAction()]);
      setAsking(false);
    } catch {
      setMessage(DISCONNECT_FAILED);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]">
      <h2 className="text-xl text-[var(--ink)]">Google Calendar</h2>
      <p className="mt-3 text-sm text-[var(--muted)]">
        {status === 'on'
          ? 'Reminders go to your Priora calendar, with an alert 10 minutes before and at the time. If you move one there, the task moves too.'
          : 'Get reminders on your phone, even when Priora is closed. Priora makes its own calendar and cannot see your other ones.'}
      </p>
      {status === 'reconnect' ? (
        <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
          Reminders are not reaching Google Calendar. Connect again to fix this.
        </p>
      ) : null}
      {message ? (
        <p
          role={problem ? 'alert' : 'status'}
          className={`mt-3 text-sm ${
            problem ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
          }`}
        >
          {message}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {status === 'on' ? null : (
          // A plain link, because this leaves for Google and must not preload.
          <a
            href="/api/calendar/connect"
            className="inline-flex h-10 items-center rounded-lg bg-[var(--mint)] px-4 whitespace-nowrap pointer-coarse:h-11 text-sm font-semibold text-[var(--on-mint)] hover:opacity-90"
          >
            {status === 'reconnect'
              ? 'Reconnect Google Calendar'
              : 'Connect Google Calendar'}
          </a>
        )}
        {status !== 'off' && !asking ? (
          <Button variant="outline" onClick={() => setAsking(true)}>
            Disconnect
          </Button>
        ) : null}
        {status !== 'off' && asking ? (
          <>
            <p className="w-full text-sm text-[var(--ink)]">
              This removes the Priora calendar and its alerts. Your tasks stay
              here.
            </p>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => void disconnect()}
            >
              {pending ? 'Disconnecting' : 'Disconnect'}
            </Button>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => setAsking(false)}
            >
              Keep connected
            </Button>
          </>
        ) : null}
      </div>
    </section>
  );
}
