import {NextResponse} from 'next/server';
import {syncAllCalendars} from '@/lib/calendar/sync';
import {processDueReminders} from '@/lib/notifications';

export const maxDuration = 60;

export async function GET(request: Request) {
  // Leaves time to finish what is under way before the limit above.
  const stopAt = Date.now() + 30_000;
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  // Without a secret anyone could start this, so only a local copy may run it.
  const allowed = secret
    ? authHeader === `Bearer ${secret}`
    : process.env.NODE_ENV !== 'production';
  if (!allowed) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  }

  // First, so a reminder moved in Google Calendar does not fire at its old time.
  const calendars = await syncAllCalendars(stopAt).catch(() => 0);
  // Counts only: alerts hold every user's task titles.
  const {scanned, created} = await processDueReminders();
  return NextResponse.json({ok: true, scanned, created, calendars});
}

export async function POST(request: Request) {
  return GET(request);
}
