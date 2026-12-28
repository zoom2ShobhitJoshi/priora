import {createHash} from 'node:crypto';
import {prisma} from '@/lib/db';

const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

/** Their messages describe the code. Others can repeat what a person typed. */
const SAFE_MESSAGES = new Set(['TypeError', 'ReferenceError', 'RangeError']);

export type ErrorDetails = {
  source: 'server' | 'browser';
  name: string;
  message?: string;
  place: string;
};

/** Leaves out the query, and ids that would make each fault look new. */
export function placeOf(path: string): string {
  return path
    .split(/[?#]/)[0]
    .replace(/\/(?=[^/]*\d)[\w-]{12,}/g, '/[id]')
    .slice(0, 120);
}

export function describeError(
  error: unknown,
  source: ErrorDetails['source'],
  path: string,
): ErrorDetails {
  const name = error instanceof Error ? error.name : 'unknown';
  // Prisma gives each kind of fault a code, such as P2024.
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    /^[A-Z][A-Z0-9_]{2,30}$/.test(String(error.code))
      ? ` ${String(error.code)}`
      : '';
  return {
    source,
    name: `${name}${code}`,
    message: error instanceof Error ? error.message : undefined,
    place: placeOf(path),
  };
}

/**
 * Saves that something broke, one row for each different fault, with how often
 * and when. It never throws: a fault while reporting must not add another.
 */
export async function recordError(
  details: ErrorDetails,
  now = new Date(),
): Promise<void> {
  const name = details.name.slice(0, 80);
  const place = placeOf(details.place);
  const message = SAFE_MESSAGES.has(name)
    ? (details.message ?? '').slice(0, 200) || null
    : null;
  const id = createHash('sha256')
    .update([details.source, name, message, place].join('\n'))
    .digest('hex')
    .slice(0, 32);
  console.error('[error-report]', {source: details.source, name, place, id});
  try {
    const {times} = await prisma.errorReport.upsert({
      where: {id},
      create: {id, source: details.source, name, message, place, lastAt: now},
      update: {lastAt: now, times: {increment: 1}},
      select: {times: true},
    });
    if (times === 1) {
      await prisma.errorReport.deleteMany({
        where: {lastAt: {lt: new Date(now.getTime() - KEEP_MS)}},
      });
    }
  } catch (failure) {
    console.error('[error-report] was not saved', {
      error: failure instanceof Error ? failure.name : 'unknown',
    });
  }
}
