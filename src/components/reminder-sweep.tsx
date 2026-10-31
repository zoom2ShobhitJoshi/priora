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
    async (result: Awaited<ReturnType<typeof sweepRemindersAction>>) => {
      if (!shouldPlayReminderSound(result.created)) {
        return;
      }

      applyCreatedAlerts(result.created, result.alerts);
      router.refresh();

      try {
        await playReminderChime();
      } catch {
        // Autoplay may still be blocked until a gesture unlocks audio.
      }

      const summary = browserNotificationFromAlerts(result.alerts);
      if (
        summary &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        new Notification(summary.title, {
          body: summary.body,
          silent: false,
        });
      }
    },
  );

  useEffect(() => {
    const unlock = () => {
      void unlockReminderAudio();
    };
    const gestures = new AbortController();
    window.addEventListener('pointerdown', unlock, {
      once: true,
      signal: gestures.signal,
    });
    window.addEventListener('keydown', unlock, {
      once: true,
      signal: gestures.signal,
    });

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      void Notification.requestPermission();
    }

    let cancelled = false;

    const run = async () => {
      const result = await sweepRemindersAction();
      if (cancelled) {
        return;
      }
      await handleSweepResult(result);
    };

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
