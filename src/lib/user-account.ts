import {cache} from 'react';
import {prisma} from '@/lib/db';
import {DEFAULT_TIME_ZONE, type Clock} from '@/lib/time-zone';

/** Null when the account was deleted. Read once for each page. */
export const findAccount = cache((userId: string) =>
  prisma.user.findUnique({where: {id: userId}, select: {timeZone: true}}),
);

export async function timeZoneOf(userId: string): Promise<string> {
  return (await findAccount(userId))?.timeZone ?? DEFAULT_TIME_ZONE;
}

export async function clockOf(userId: string): Promise<Clock> {
  return {now: new Date(), zone: await timeZoneOf(userId)};
}
