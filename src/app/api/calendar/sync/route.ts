import {NextResponse, type NextRequest} from 'next/server';
import {syncCalendar} from '@/lib/calendar/sync';
import {requireUserId} from '@/lib/session';

export const maxDuration = 60;

/** A route and not a server action: those queue, so a tap on a card would wait. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  const pull = request.nextUrl.searchParams.has('pull');
  return NextResponse.json(await syncCalendar(userId, {pull}));
}
