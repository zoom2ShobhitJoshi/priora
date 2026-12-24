import {createHash, randomBytes} from 'node:crypto';
import {NextResponse, type NextRequest} from 'next/server';
import {calendarConfigured, consentUrl} from '@/lib/calendar/google';
import {requireUserId} from '@/lib/session';

export async function GET(request: NextRequest) {
  await requireUserId();
  const {origin} = request.nextUrl;
  if (!calendarConfigured()) {
    return NextResponse.redirect(new URL('/settings?calendar=failed', origin));
  }
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const response = NextResponse.redirect(
    consentUrl({origin, state, challenge}),
  );
  response.cookies.set('priora.calendar', `${state}.${verifier}`, {
    httpOnly: true,
    secure: origin.startsWith('https:'),
    sameSite: 'lax',
    path: '/api/calendar',
    maxAge: 600,
  });
  return response;
}
