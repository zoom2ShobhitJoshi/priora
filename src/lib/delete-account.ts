import {disconnectCalendar} from '@/lib/calendar/sync';
import {prisma} from '@/lib/db';

/**
 * `calendar-left`: everything here is gone, but Google did not let Priora take
 * its calendar out of the person's Google account.
 */
export type DeletedAccount = 'deleted' | 'calendar-left';

/**
 * Removes the person and everything kept about them. All their rows hang off
 * the User row and go with it; delete-account.test.ts fails if a new table does
 * not. Error reports hold nobody's name, so none of them belong to a person.
 */
export async function deleteAccount(userId: string): Promise<DeletedAccount> {
  // First, because this needs the key that is about to be deleted. Google being
  // unavailable does not keep the person's data here.
  const calendar = await disconnectCalendar(userId);
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: {id: userId},
      select: {email: true},
    });
    if (user?.email) {
      await tx.verificationToken.deleteMany({where: {identifier: user.email}});
    }
    await tx.user.deleteMany({where: {id: userId}});
  });
  return calendar === 'removed' ? 'deleted' : 'calendar-left';
}
