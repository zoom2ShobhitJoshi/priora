import {prisma} from '@/lib/db';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const LIMITS = {
  'ai-minute': {ms: MINUTE, max: 20},
  'ai-day': {ms: DAY, max: 200},
  'error-day': {ms: DAY, max: 50},
} as const;

type UsageKind = keyof typeof LIMITS;

/** Counts one use and says whether it is within the limit. */
export async function withinLimit(
  userId: string,
  kind: UsageKind,
  now = new Date(),
): Promise<boolean> {
  const {ms, max} = LIMITS[kind];
  const windowStart = new Date(Math.floor(now.getTime() / ms) * ms);
  const {count} = await prisma.usage.upsert({
    where: {userId_kind_windowStart: {userId, kind, windowStart}},
    create: {userId, kind, windowStart},
    update: {count: {increment: 1}},
    select: {count: true},
  });
  if (count === 1) {
    await prisma.usage.deleteMany({
      where: {userId, kind, windowStart: {lt: windowStart}},
    });
  }
  return count <= max;
}

/**
 * Whether this person may use the paid AI now. When the count cannot be read
 * the answer is no, because Priora still understands most sentences itself.
 */
export async function mayUseAi(userId: string): Promise<boolean> {
  try {
    return (
      (await withinLimit(userId, 'ai-minute')) &&
      (await withinLimit(userId, 'ai-day'))
    );
  } catch (error) {
    console.error('[usage] AI use was not counted', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return false;
  }
}
