'use server';

import {revalidatePath} from 'next/cache';
import {signOut} from '@/auth';
import {prisma} from '@/lib/db';
import {deleteAccount, type DeletedAccount} from '@/lib/delete-account';
import {requireUserId} from '@/lib/session';
import {parseTimeZone} from '@/lib/time-zone';

export async function setTimeZoneAction(raw: string) {
  const userId = await requireUserId();
  const timeZone = parseTimeZone(raw);
  if (!timeZone) {
    throw new Error('Time zone is not known');
  }
  await prisma.user.update({where: {id: userId}, data: {timeZone}});
  revalidatePath('/', 'layout');
}

/** The device's own time zone, for somebody who has none yet. */
export async function detectTimeZoneAction(raw: string) {
  const userId = await requireUserId();
  const timeZone = parseTimeZone(raw);
  if (!timeZone) {
    return;
  }
  // Never over a zone that the person chose on another device.
  await prisma.user.updateMany({
    where: {id: userId, timeZone: null},
    data: {timeZone},
  });
  revalidatePath('/', 'layout');
}

/** Deletes the signed-in person's own account. There is no way back. */
export async function deleteAccountAction(): Promise<DeletedAccount> {
  const result = await deleteAccount(await requireUserId());
  await signOut({redirect: false});
  return result;
}
