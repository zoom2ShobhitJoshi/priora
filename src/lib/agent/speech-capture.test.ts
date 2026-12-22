import {describe, expect, it} from 'vitest';
import {
  SPEECH_FAILURE_REASONS,
  speechDevice,
  speechFailureMessage,
  speechFailureReason,
  speechListensContinuously,
  speechRetryLimit,
} from '@/lib/agent/speech-capture';

const desktop = {iphone: false, android: false, homeScreen: false};
const iphone = {...desktop, iphone: true};
const android = {...desktop, android: true};

describe('speechFailureReason', () => {
  it('ignores a pause and an aborted take', () => {
    expect(speechFailureReason('no-speech')).toBeNull();
    expect(speechFailureReason('aborted')).toBeNull();
    expect(speechFailureReason(undefined)).toBeNull();
  });

  it('tells the causes apart', () => {
    expect(speechFailureReason('not-allowed')).toBe('blocked');
    expect(speechFailureReason('service-not-allowed')).toBe('service-blocked');
    expect(speechFailureReason('audio-capture')).toBe('no-microphone');
    expect(speechFailureReason('network')).toBe('network');
    expect(speechFailureReason('something-new')).toBe('other');
  });
});

describe('speechFailureMessage', () => {
  it('names a browser that works on that device', () => {
    expect(speechFailureMessage('unsupported', android)).toContain('Chrome');
    expect(speechFailureMessage('unsupported', iphone)).toContain('Safari');
  });

  it('mentions Siri on an iPhone only', () => {
    expect(speechFailureMessage('service-blocked', iphone)).toContain('Siri');
    expect(speechFailureMessage('service-blocked', android)).not.toContain(
      'Siri',
    );
  });

  it('sends a Home Screen app to Safari', () => {
    const device = {...iphone, homeScreen: true};
    expect(speechFailureMessage('service-blocked', device)).toContain('Safari');
    expect(speechFailureMessage('did-not-start', device)).toContain('Safari');
  });

  it('has a message for every reason', () => {
    for (const reason of SPEECH_FAILURE_REASONS) {
      expect(speechFailureMessage(reason, desktop)).not.toBe('');
    }
  });
});

describe('speechDevice', () => {
  const base = {platform: '', touchPoints: 5, homeScreen: false};

  it('knows an iPhone, an iPad that says it is a Mac, and Android', () => {
    expect(speechDevice({...base, userAgent: 'iPhone'}).iphone).toBe(true);
    expect(
      speechDevice({...base, userAgent: 'Macintosh', platform: 'MacIntel'})
        .iphone,
    ).toBe(true);
    const phone = speechDevice({
      ...base,
      userAgent: 'Android 16',
      platform: 'MacIntel',
    });
    expect(phone.android).toBe(true);
    expect(phone.iphone).toBe(false);
  });

  it('does not take a Mac for an iPad', () => {
    expect(
      speechDevice({
        ...base,
        userAgent: 'Macintosh',
        platform: 'MacIntel',
        touchPoints: 0,
      }).iphone,
    ).toBe(false);
  });
});

describe('listening', () => {
  it('takes one phrase at a time on a phone', () => {
    expect(speechListensContinuously(true)).toBe(false);
    expect(speechListensContinuously(false)).toBe(true);
  });

  it('gives up on silence sooner', () => {
    expect(speechRetryLimit('no-speech')).toBeLessThan(speechRetryLimit('x'));
  });
});
