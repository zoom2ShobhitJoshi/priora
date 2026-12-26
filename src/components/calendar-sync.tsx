'use client';

import {useRouter} from 'next/navigation';
import {useEffect, useEffectEvent, useState} from 'react';
import {syncCalendarAction} from '@/app/actions/calendar';

const EVERY_MS = 5 * 60_000;

/** Outside the component, so moving between pages does not sync again. */
let lastRun = 0;
let lastStatus: string = 'off';

/** Brings in events moved in Google Calendar and says when alerts will not come. */
export function CalendarSync({hideReconnect}: {hideReconnect: boolean}) {
  const router = useRouter();
  const [status, setStatus] = useState(lastStatus);

  const run = useEffectEvent(async () => {
    if (
      document.visibilityState !== 'visible' ||
      Date.now() - lastRun < EVERY_MS
    ) {
      return;
    }
    lastRun = Date.now();
    try {
      const result = await syncCalendarAction();
      lastStatus = result.status;
      setStatus(result.status);
      if (result.boardChanged) {
        router.refresh();
      }
    } catch {
      // Offline or signed out. The next run tries again.
    }
  });

  useEffect(() => {
    const check = () => void run();
    check();
    const id = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  if (status === 'late') {
    return (
      <p role="status" className="mb-6 text-sm text-[var(--muted)]">
        Google Calendar is not up to date yet. Priora will keep trying.
      </p>
    );
  }
  if (status === 'reconnect' && !hideReconnect) {
    return (
      <p role="alert" className="mb-6 text-sm text-[var(--danger)]">
        Reminders are not reaching Google Calendar.{' '}
        <a href="/settings" className="font-semibold underline">
          Reconnect in Settings
        </a>
      </p>
    );
  }
  return null;
}
