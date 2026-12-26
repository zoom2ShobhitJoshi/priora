'use server';

import {revalidatePath} from 'next/cache';
import {
  disconnectCalendar,
  syncCalendar,
  type SyncResult,
} from '@/lib/calendar/sync';
import {requireUserId} from '@/lib/session';

export async function syncCalendarAction(): Promise<SyncResult> {
  return syncCalendar(await requireUserId(), {pull: true});
}

export async function disconnectCalendarAction(): Promise<{removed: boolean}> {
  const removed = await disconnectCalendar(await requireUserId());
  revalidatePath('/settings');
  return {removed};
}
