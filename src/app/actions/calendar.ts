'use server';

import {revalidatePath} from 'next/cache';
import {disconnectCalendar, type DisconnectResult} from '@/lib/calendar/sync';
import {requireUserId} from '@/lib/session';

export async function disconnectCalendarAction(): Promise<DisconnectResult> {
  const result = await disconnectCalendar(await requireUserId());
  revalidatePath('/settings');
  return result;
}
