'use server';

import {revalidatePath} from 'next/cache';
import {checkForMoves} from '@/lib/calendar/sync';
import {
  markAllNotificationsRead,
  markNotificationRead,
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
  const result = await processDueReminders(new Date(), {
    userId,
    beforeFiring: (taskIds) => checkForMoves(userId, taskIds),
  });
  revalidatePath('/notifications');
  revalidatePath('/');
  revalidatePath('/board');
  return result;
}
