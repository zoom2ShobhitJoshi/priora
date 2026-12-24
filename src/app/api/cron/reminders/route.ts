import {NextResponse} from 'next/server';
import {syncAllCalendars} from '@/lib/calendar/sync';
import {processDueReminders} from '@/lib/notifications';

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  }

  // Counts only: alerts hold every user's task titles.
  const {scanned, created} = await processDueReminders();
  const calendars = await syncAllCalendars().catch(() => 0);
  return NextResponse.json({ok: true, scanned, created, calendars});
}

export async function POST(request: Request) {
  return GET(request);
}
