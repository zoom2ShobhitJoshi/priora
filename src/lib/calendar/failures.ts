import {CalendarAccessError, GoogleRequestError} from '@/lib/calendar/google';
import {prisma} from '@/lib/db';

const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

/** Only Google's own words are kept. Another error could hold a task title. */
export function reasonOf(error: unknown): string {
  if (
    error instanceof CalendarAccessError ||
    error instanceof GoogleRequestError
  ) {
    return error.message.trim().slice(0, 200);
  }
  return error instanceof Error ? error.name : 'unknown';
}

/**
 * Saves why the calendar did not work, one row for each person and reason, so
 * that "did it break?" has an answer. Search the server log for [calendar].
 */
export async function recordCalendarFailure(
  userId: string,
  what: 'connect' | 'disconnect' | 'sync' | 'event',
  error: unknown,
): Promise<void> {
  const reason = `${what}: ${reasonOf(error)}`;
  console.error(`[calendar] ${reason}`);
  const lastAt = new Date();
  try {
    await prisma.calendarFailure.upsert({
      where: {userId_reason: {userId, reason}},
      create: {userId, reason, lastAt},
      update: {lastAt, times: {increment: 1}},
    });
    await prisma.calendarFailure.deleteMany({
      where: {userId, lastAt: {lt: new Date(lastAt.getTime() - KEEP_MS)}},
    });
  } catch (failure) {
    console.error(`[calendar] failure was not saved: ${reasonOf(failure)}`);
  }
}
