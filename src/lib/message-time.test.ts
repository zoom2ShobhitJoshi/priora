import {describe, expect, it} from 'vitest';
import {speechFailureMessage} from '@/lib/agent/speech-capture';
import {messageMs} from '@/lib/message-time';

const iphone = {iphone: true, android: false, homeScreen: false};

describe('messageMs', () => {
  it('clears a short message after 3 seconds', () => {
    expect(messageMs('Moved to Completed')).toBe(3_000);
    expect(messageMs(speechFailureMessage('nothing-heard', iphone))).toBe(
      3_000,
    );
  });

  it('leaves time to read what to change in the settings', () => {
    expect(messageMs(speechFailureMessage('blocked', iphone))).toBe(6_000);
    expect(messageMs(speechFailureMessage('service-blocked', iphone))).toBe(
      6_000,
    );
  });
});
