import {after, NextResponse, type NextRequest} from 'next/server';
import {recordCalendarFailure} from '@/lib/calendar/failures';
import {CALENDAR_SCOPE, exchangeCode} from '@/lib/calendar/google';
import {connectCalendar, syncCalendar} from '@/lib/calendar/sync';
import {requireUserId} from '@/lib/session';

export const maxDuration = 60;

type Outcome = 'connected' | 'replaced' | 'cancelled' | 'permission' | 'failed';

export async function GET(request: NextRequest) {
  const stopAt = Date.now() + 40_000;
  const userId = await requireUserId();
  const outcome = await finish(request, userId);
  if (outcome === 'connected' || outcome === 'replaced') {
    after(() => syncCalendar(userId, {retry: true, stopAt}));
  }
  const response = NextResponse.redirect(
    new URL(`/settings?calendar=${outcome}`, request.nextUrl.origin),
  );
  response.cookies.set('priora.calendar', '', {
    path: '/api/calendar',
    maxAge: 0,
  });
  return response;
}

async function finish(request: NextRequest, userId: string): Promise<Outcome> {
  const {searchParams, origin} = request.nextUrl;
  const saved = request.cookies.get('priora.calendar')?.value ?? '';
  const [state, verifier] = saved.split('.');
  if (!state || !verifier || searchParams.get('state') !== state) {
    return 'failed';
  }
  const code = searchParams.get('code');
  if (!code) {
    return searchParams.get('error') === 'access_denied'
      ? 'cancelled'
      : 'failed';
  }
  try {
    const reply = await exchangeCode({code, verifier, origin});
    if (!reply.scope?.split(' ').includes(CALENDAR_SCOPE)) {
      return 'permission';
    }
    if (!reply.access_token || !reply.refresh_token) {
      return 'failed';
    }
    const cleared = await connectCalendar(userId, {
      accessToken: reply.access_token,
      refreshToken: reply.refresh_token,
    });
    return cleared ? 'connected' : 'replaced';
  } catch (error) {
    await recordCalendarFailure(userId, 'connect', error);
    return 'failed';
  }
}
