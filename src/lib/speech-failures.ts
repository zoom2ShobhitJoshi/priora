import {
  SPEECH_FAILURE_REASONS,
  SPEECH_SCREENS,
} from '@/lib/agent/speech-capture';
import {prisma} from '@/lib/db';

const KEEP_DAYS = 90;
const DAILY_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SpeechFailureReport = {
  reason: string;
  screen: string;
  detail?: string;
  homeScreen?: boolean;
};

/** Saves why the microphone failed. Unknown values are dropped, not stored. */
export async function recordSpeechFailure(
  userId: string,
  report: SpeechFailureReport,
  browser: string,
  now = new Date(),
): Promise<boolean> {
  const reason = SPEECH_FAILURE_REASONS.find((item) => item === report.reason);
  const screen = SPEECH_SCREENS.find((item) => item === report.screen);
  if (!reason || !screen) {
    return false;
  }
  const today = await prisma.speechFailure.count({
    where: {userId, createdAt: {gte: new Date(now.getTime() - DAY_MS)}},
  });
  if (today >= DAILY_LIMIT) {
    return false;
  }
  await prisma.speechFailure.deleteMany({
    where: {
      userId,
      createdAt: {lt: new Date(now.getTime() - KEEP_DAYS * DAY_MS)},
    },
  });
  await prisma.speechFailure.create({
    data: {
      userId,
      reason,
      screen,
      detail: String(report.detail ?? '').slice(0, 100) || null,
      browser: browser.slice(0, 300),
      homeScreen: report.homeScreen === true,
    },
  });
  return true;
}
