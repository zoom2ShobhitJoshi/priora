/** Short two-tone chime via Web Audio (no asset file). */

let sharedContext: AudioContext | null = null;
let unlocked = false;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext})
      .webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!sharedContext) {
    sharedContext = new AudioCtx();
  }
  return sharedContext;
}

/** Call once after a user gesture so later reminder chimes are allowed. */
export async function unlockReminderAudio(): Promise<void> {
  const ctx = getContext();
  if (!ctx) {
    return;
  }
  if (ctx.state !== 'running') {
    await ctx.resume();
  }
  unlocked = true;
}

export function isReminderAudioUnlocked(): boolean {
  return unlocked;
}

export async function playReminderChime(): Promise<void> {
  const ctx = getContext();
  if (!ctx) {
    return;
  }
  // An iPhone also interrupts audio, for a call or when the app is left.
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  unlocked = true;

  const now = ctx.currentTime;
  const tones = [
    {freq: 880, start: 0, dur: 0.12},
    {freq: 1174.66, start: 0.12, dur: 0.18},
  ];

  for (const tone of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = tone.freq;
    gain.gain.setValueAtTime(0.0001, now + tone.start);
    gain.gain.exponentialRampToValueAtTime(0.18, now + tone.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + tone.start + tone.dur,
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + tone.start);
    osc.stop(now + tone.start + tone.dur + 0.02);
  }
}
