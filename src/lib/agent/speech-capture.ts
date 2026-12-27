export const SPEECH_TIMES = {
  /** Long enough to answer a permission prompt. */
  startMs: 15_000,
  /** Nothing said at all since the microphone opened. */
  silenceMs: 10_000,
  /** The pause that ends a sentence. */
  pauseMs: 3_000,
  /** Background noise can sound like speech, so listening always ends. */
  longestMs: 60_000,
};

/** How often a session that ends for no clear reason is started again. */
export const SPEECH_RETRY_LIMIT = 5;

export const SPEECH_FAILURE_REASONS = [
  'unsupported',
  'blocked',
  'service-blocked',
  'no-microphone',
  'network',
  'nothing-heard',
  'did-not-start',
  'too-long',
  'stopped',
  'other',
] as const;

export type SpeechFailureReason = (typeof SPEECH_FAILURE_REASONS)[number];

export const SPEECH_SCREENS = ['board', 'chat', 'rename'] as const;

export type SpeechScreen = (typeof SPEECH_SCREENS)[number];

export type SpeechDevice = {
  iphone: boolean;
  android: boolean;
  homeScreen: boolean;
};

export function speechDevice(input: {
  userAgent: string;
  platform: string;
  touchPoints: number;
  homeScreen: boolean;
}): SpeechDevice {
  const android = /Android/.test(input.userAgent);
  return {
    // An iPad says it is a Mac, but a Mac has no touch screen.
    iphone:
      !android &&
      (/iPad|iPhone|iPod/.test(input.userAgent) ||
        (input.platform === 'MacIntel' && input.touchPoints > 1)),
    android,
    homeScreen: input.homeScreen,
  };
}

/** Null means the recognition event should not be shown as a failure. */
export function speechFailureReason(
  code: string | undefined,
): SpeechFailureReason | null {
  switch (code) {
    case undefined:
    case '':
    case 'aborted':
    case 'no-speech':
      return null;
    case 'not-allowed':
      return 'blocked';
    case 'service-not-allowed':
      return 'service-blocked';
    case 'audio-capture':
      return 'no-microphone';
    case 'network':
      return 'network';
    default:
      return 'other';
  }
}

/** An iPhone may refuse voice to Home Screen apps, but its keyboard still has it. */
const HOME_SCREEN_VOICE =
  'The iPhone did not allow voice here. Tap the text box and use the microphone on the keyboard, or open Priora in Safari.';

export function speechFailureMessage(
  reason: SpeechFailureReason,
  device: SpeechDevice,
): string {
  switch (reason) {
    case 'unsupported':
      if (device.iphone && device.homeScreen) {
        return HOME_SCREEN_VOICE;
      }
      if (device.iphone) {
        return 'Voice does not work in this browser. Open Priora in Safari, or type instead.';
      }
      if (device.android) {
        return 'Voice does not work in this browser. Open Priora in Chrome, or type instead.';
      }
      return 'Voice does not work in this browser. Use Chrome, Edge or Safari, or type instead.';
    case 'blocked':
      return 'The microphone is blocked. Allow it for this site in your browser settings, then tap the microphone again.';
    case 'service-blocked':
      if (device.iphone && device.homeScreen) {
        return HOME_SCREEN_VOICE;
      }
      if (device.iphone) {
        return 'Voice needs Siri. Turn on Siri in the Settings app, then tap the microphone again.';
      }
      return 'This browser is not allowing voice. Check the microphone in its site settings, or type instead.';
    case 'no-microphone':
      return 'No microphone was found. Close other apps that are using it, or type instead.';
    case 'network':
      return 'The voice service could not be reached. Check your connection, then tap the microphone again.';
    case 'nothing-heard':
      return 'Nothing was heard. Tap the microphone and speak a little closer.';
    case 'did-not-start':
      if (device.iphone && device.homeScreen) {
        return HOME_SCREEN_VOICE;
      }
      return 'The microphone did not start. If you are asked to allow it, choose Allow, then tap the microphone again.';
    case 'too-long':
      return 'Voice stops after 60 seconds. Tap the microphone to say it again, or finish by typing.';
    case 'stopped':
    case 'other':
      return 'Voice stopped working. Tap the microphone to try again, or type instead.';
  }
}

/** Phones listen to one phrase at a time, and the hook starts the next one. */
export function speechListensContinuously(coarsePointer: boolean): boolean {
  return !coarsePointer;
}
