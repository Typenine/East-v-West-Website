import { NextRequest, NextResponse } from 'next/server';
import { isCronAuthorized } from '@/lib/server/cron-auth';
import { retryPendingBallotNotifications } from '@/lib/server/ballot-notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const result = await retryPendingBallotNotifications();
    return NextResponse.json(result, { status: result.deferred ? 207 : 200 });
  } catch {
    console.error('[endorse] ballot notification retry job failed');
    return NextResponse.json({ error: 'Retry job failed' }, { status: 500 });
  }
}
