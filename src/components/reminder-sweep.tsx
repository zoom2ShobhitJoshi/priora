'use client';

import {useRouter} from 'next/navigation';
import {useEffect, useEffectEvent, useRef} from 'react';
import {sweepRemindersAction} from '@/app/actions/notifications';
import {useNotificationLive} from '@/components/notification-live';
import {
  browserNotificationFromAlerts,
  shouldPlayReminderSound,
} from '@/lib/notification-alert';
import {nextCheckMs, RETRY_MS} from '@/lib/reminder-check';
import {
  playReminderChime,
  unlockReminderAudio,
} from '@/lib/reminder-chime';

/**
 * Fires due reminders into the Notifications inbox while any app page is open.
 * It asks the server when the next one is due, not every few seconds. A new
 * `nextReminder` means that a reminder was set or moved, so it asks again.
 */
export function ReminderSweep({nextReminder}: {nextReminder: string | null}) {
  const router = useRouter();
  const check = useRef<(() => void) | null>(null);
  const checkedFor = useRef(nextReminder);
  const {applyCreatedAlerts} = useNotificationLive();

  const handleSweepResult = useEffectEvent(
    (result: Awaited<ReturnType<typeof sweepRemindersAction>>) => {
      if (!shouldPlayReminderSound(result.created)) {
        return;
      }

      applyCreatedAlerts(result.created, result.alerts);
      router.refresh();

      // Not awaited: an iPhone can leave this waiting for a tap forever.
      playReminderChime().catch(() => {});

      const summary = browserNotificationFromAlerts(result.alerts);
      if (
        summary &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(summary.title, {
            body: summary.body,
            silent: false,
          });
        } catch {
          // Phones do not let a page show one. The inbox and toast still do.
        }
      }
    },
  );

  useEffect(() => {
    const unlock = () => {
      unlockReminderAudio().catch(() => {});
    };
    const gestures = new AbortController();
    // Every tap, because an iPhone stops the audio when the app is left.
    window.addEventListener('pointerdown', unlock, {
      signal: gestures.signal,
    });
    window.addEventListener('keydown', unlock, {
      signal: gestures.signal,
    });

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      void Notification.requestPermission();
    }

    let cancelled = false;
    let busy = false;
    let again = false;
    let timer = 0;

    // One at a time: taps wait behind a slow check. It also runs in a hidden
    // tab, so a reminder still chimes while another tab is open.
    const run = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      window.clearTimeout(timer);
      let wait = RETRY_MS;
      try {
        const result = await sweepRemindersAction();
        wait = nextCheckMs(result.nextInMs);
        if (!cancelled) {
          handleSweepResult(result);
        }
      } catch {
        // No connection. The next check tries again.
      } finally {
        busy = false;
        if (!cancelled) {
          timer = window.setTimeout(() => void run(), again ? 0 : wait);
          again = false;
        }
      }
    };
    check.current = () => void run();
    // A phone pauses the page, so check at once when it is opened again.
    const onVisible = () => {
      if (!document.hidden) {
        void run();
      }
    };
    document.addEventListener('visibilitychange', onVisible, {
      signal: gestures.signal,
    });

    void run();

    return () => {
      cancelled = true;
      check.current = null;
      window.clearTimeout(timer);
      gestures.abort();
    };
  }, []);

  useEffect(() => {
    if (checkedFor.current !== nextReminder) {
      checkedFor.current = nextReminder;
      check.current?.();
    }
  }, [nextReminder]);

  return null;
}
