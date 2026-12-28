import {auth} from '@/auth';
import {recordError} from '@/lib/error-reports';
import {withinLimit} from '@/lib/usage';

/** Takes a fault from the browser of somebody who is signed in. */
export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return new Response(null, {status: 401});
  }
  const text = await request.text();
  let body: {name?: unknown; message?: unknown; place?: unknown} | null = null;
  try {
    body = text.length <= 2_000 ? JSON.parse(text) : null;
  } catch {
    // Answered below.
  }
  if (typeof body?.name !== 'string' || typeof body.place !== 'string') {
    return new Response(null, {status: 400});
  }
  const allowed = await withinLimit(userId, 'error-day').catch(() => false);
  if (allowed) {
    await recordError({
      source: 'browser',
      name: body.name,
      message: typeof body.message === 'string' ? body.message : undefined,
      place: body.place,
    });
  }
  return new Response(null, {status: 204});
}
