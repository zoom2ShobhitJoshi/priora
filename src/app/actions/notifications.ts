'use server';

import {revalidatePath} from 'next/cache';
import {checkForMoves} from '@/lib/calendar/sync';
import {
  markAllNotificationsRead,
  markNotificationRead,
  nextReminderAt,
  processDueReminders,
} from '@/lib/notifications';
import {requireUserId} from '@/lib/session';

export async function markNotificationReadAction(id: string) {
  const userId = await requireUserId();
  await markNotificationRead(userId, id);
  revalidatePath('/notifications');
  revalidatePath('/');
  revalidatePath('/board');
}

export async function markAllNotificationsReadAction() {
  const userId = await requireUserId();
  await markAllNotificationsRead(userId);
  revalidatePath('/notifications');
  revalidatePath('/');
  revalidatePath('/board');
}

/** Called from the app shell so due reminders appear without waiting for cron. */
export async function sweepRemindersAction() {
  const userId = await requireUserId();
  const now = new Date();
  const result = await processDueReminders(now, {
    userId,
    beforeFiring: (taskIds) => checkForMoves(userId, taskIds),
  });
  if (result.created > 0) {
    revalidatePath('/notifications');
    revalidatePath('/');
    revalidatePath('/board');
  }
  // From the time used above, so a reminder due meanwhile is not passed over.
  const next = await nextReminderAt(userId, now);
  return {
    ...result,
    // A wait, not a time, because the clock on the device may be wrong.
    nextInMs: next ? next.getTime() - Date.now() : null,
  };
}
