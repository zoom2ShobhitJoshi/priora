'use client';

import {useRouter} from 'next/navigation';
import {useEffect, useEffectEvent} from 'react';
import {sweepRemindersAction} from '@/app/actions/notifications';
import {useNotificationLive} from '@/components/notification-live';
import {
  browserNotificationFromAlerts,
  shouldPlayReminderSound,
} from '@/lib/notification-alert';
import {
  playReminderChime,
  unlockReminderAudio,
} from '@/lib/reminder-chime';

const SWEEP_MS = 5_000;

/** Fires due reminders into the Notifications inbox while any app page is open. */
export function ReminderSweep() {
  const router = useRouter();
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

    // One at a time: taps wait behind a slow check. It also runs in a hidden
    // tab, so a reminder still chimes while another tab is open.
    const run = async () => {
      if (busy) {
        return;
      }
      busy = true;
      try {
        const result = await sweepRemindersAction();
        if (!cancelled) {
          handleSweepResult(result);
        }
      } catch {
        // No connection. The next check tries again.
      } finally {
        busy = false;
      }
    };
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
    const id = window.setInterval(() => {
      void run();
    }, SWEEP_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      gestures.abort();
    };
  }, []);

  return null;
}
