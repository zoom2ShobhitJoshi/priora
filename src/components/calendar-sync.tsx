'use client';

import {useRouter} from 'next/navigation';
import {useEffect, useEffectEvent, useState} from 'react';
import {useAutoClear} from '@/components/use-auto-clear';
import type {SyncResult} from '@/lib/calendar/sync';

/** Sends what Google missed. It asks Google nothing when the two match. */
const PUSH_MS = 20_000;
/** Looks for events moved in Google Calendar. */
const PULL_MS = 5 * 60_000;

/** Outside the component, so moving between pages does not sync again. */
let lastRun = 0;
let lastPull = 0;
let lastStatus: SyncResult['status'] = 'off';
/** Shown once for each time it falls behind, not after every try. */
let lateShown = false;
const LATE_MS = 5_000;

/** Brings in events moved in Google Calendar and says when alerts will not come. */
export function CalendarSync({hideReconnect}: {hideReconnect: boolean}) {
  const router = useRouter();
  const [status, setStatus] = useState(lastStatus);
  const [late, setLate] = useState(false);
  const hold = useAutoClear(late || null, LATE_MS, () => setLate(false));

  const run = useEffectEvent(async () => {
    const now = Date.now();
    const pull = now - lastPull >= PULL_MS;
    const push = lastStatus !== 'off' && now - lastRun >= PUSH_MS;
    if (document.visibilityState !== 'visible' || !(pull || push)) {
      return;
    }
    lastRun = now;
    if (pull) {
      lastPull = now;
    }
    try {
      const response = await fetch(`/api/calendar/sync${pull ? '?pull' : ''}`, {
        method: 'POST',
      });
      const result = (await response.json()) as SyncResult;
      // While another run is busy, keep what is shown.
      if (result.status !== 'busy' || lastStatus === 'off') {
        lastStatus = result.status;
        setStatus(result.status);
      }
      if (result.status === 'late' && !lateShown) {
        lateShown = true;
        setLate(true);
      } else if (result.status === 'on' || result.status === 'off') {
        lateShown = false;
        setLate(false);
      }
      if (
        pull &&
        !result.pulled &&
        (result.status === 'late' || result.status === 'busy')
      ) {
        // Nothing was looked for, so ask again with the next run.
        lastPull = 0;
      }
      if (result.boardChanged) {
        router.refresh();
      }
    } catch {
      // Offline or signed out. The next run tries again.
      if (pull) {
        lastPull = 0;
      }
    }
  });

  useEffect(() => {
    const check = () => void run();
    check();
    const id = window.setInterval(check, PUSH_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  if (late) {
    return (
      <p
        role="status"
        className="text-sm leading-tight text-[var(--muted)]"
        {...hold}
      >
        Google Calendar is not up to date yet. Priora will keep trying.
      </p>
    );
  }
  if (status === 'reconnect' && !hideReconnect) {
    return (
      <p role="alert" className="text-sm leading-tight text-[var(--danger)]">
        Reminders are not reaching Google Calendar.{' '}
        <a href="/settings" className="font-semibold underline">
          Reconnect in Settings
        </a>
      </p>
    );
  }
  return null;
}
