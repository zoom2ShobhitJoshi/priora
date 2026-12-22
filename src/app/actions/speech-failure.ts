'use server';

import {headers} from 'next/headers';
import {requireUserId} from '@/lib/session';
import {
  recordSpeechFailure,
  type SpeechFailureReport,
} from '@/lib/speech-failures';

export async function recordSpeechFailureAction(report: SpeechFailureReport) {
  const userId = await requireUserId();
  const browser = (await headers()).get('user-agent') ?? 'unknown';
  try {
    await recordSpeechFailure(userId, report, browser);
  } catch (error) {
    // Without the table yet, the reason still reaches the server log.
    console.error('Speech failure was not saved', {
      reason: String(report?.reason).slice(0, 40),
      error: error instanceof Error ? error.name : 'unknown',
    });
  }
}
