import {NextResponse} from 'next/server';
import {processDueReminders} from '@/lib/notifications';

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  }

  const result = await processDueReminders();
  return NextResponse.json({ok: true, ...result});
}

export async function POST(request: Request) {
  return GET(request);
}
