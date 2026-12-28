import {describe, expect, it, vi} from 'vitest';
import {
  cleanWithOnDeviceModel,
  onDeviceTaskPrompt,
  parseOnDeviceTaskReply,
  type OnDeviceLanguageModel,
} from '@/lib/agent/on-device-task';

/** Tuesday 10 November 2026, 10:00 IST. */
const NOW = {
  now: new Date('2026-11-10T04:30:00.000Z'),
  zone: 'Asia/Kolkata',
};

const CLEAN = {
  title: 'a new version of Para',
  notes: '',
  priority: 'MEDIUM',
  reminderDate: '2026-11-11',
  reminderTime: '11:00',
  needsAmpm: false,
  hour: null,
  minute: null,
};

function client(
  availability: string,
  reply: string | Error = JSON.stringify(CLEAN),
): OnDeviceLanguageModel {
  return {
    availability: vi.fn(async () => availability),
    create: vi.fn(async () => ({
      prompt: vi.fn(async () => {
        if (reply instanceof Error) {
          throw reply;
        }
        return reply;
      }),
      destroy: vi.fn(),
    })),
  };
}

describe('parseOnDeviceTaskReply', () => {
  it('reads a model JSON task and polishes the title', () => {
    expect(parseOnDeviceTaskReply(JSON.stringify(CLEAN))).toEqual({
      title: 'A new version of Priora',
      notes: '',
      priority: 'MEDIUM',
      reminderDate: '2026-11-11',
      reminderTime: '11:00',
      warnings: [],
      ambiguousTime: null,
    });
  });

  it('keeps a bare hour for an am or pm choice', () => {
    expect(
      parseOnDeviceTaskReply(
        JSON.stringify({
          ...CLEAN,
          reminderTime: null,
          needsAmpm: true,
          hour: 11,
          minute: 0,
        }),
      ),
    ).toMatchObject({
      title: 'A new version of Priora',
      reminderDate: '2026-11-11',
      reminderTime: null,
      warnings: ['missing_ampm'],
      ambiguousTime: {hour: 11, minute: 0},
    });
  });

  it('uses 9:30 when the model heard a date and no time', () => {
    expect(
      parseOnDeviceTaskReply(
        JSON.stringify({
          ...CLEAN,
          reminderTime: null,
        }),
      ),
    ).toMatchObject({
      reminderDate: '2026-11-11',
      reminderTime: '09:30',
      warnings: [],
    });
  });

  it('rejects a reply the rules should handle instead', () => {
    expect(parseOnDeviceTaskReply('Sure, here is the task.')).toBeNull();
    expect(
      parseOnDeviceTaskReply(
        JSON.stringify({
          ...CLEAN,
          title: 'a new version of Para schedule it for',
        }),
      ),
    ).toBeNull();
    expect(
      parseOnDeviceTaskReply(
        JSON.stringify({...CLEAN, reminderDate: '2026-02-31'}),
      ),
    ).toBeNull();
  });
});

describe('cleanWithOnDeviceModel', () => {
  it('asks the model only when it is already on the device', async () => {
    const ready = client('available');
    await expect(cleanWithOnDeviceModel('ship it', NOW, ready)).resolves.toMatchObject({
      title: 'A new version of Priora',
      reminderTime: '11:00',
    });
    expect(ready.create).toHaveBeenCalledOnce();

    const waiting = client('downloadable');
    await expect(cleanWithOnDeviceModel('ship it', NOW, waiting)).resolves.toBeNull();
    expect(waiting.create).not.toHaveBeenCalled();

    await expect(cleanWithOnDeviceModel('ship it', NOW, null)).resolves.toBeNull();
  });

  it('returns null when the model reply cannot be saved', async () => {
    const broken = client('available', new Error('model failed'));
    await expect(cleanWithOnDeviceModel('ship it', NOW, broken)).resolves.toBeNull();
    const prose = client('available', 'I heard a task');
    await expect(cleanWithOnDeviceModel('ship it', NOW, prose)).resolves.toBeNull();
  });

  it('tells the model the IST date and the sentence', () => {
    const prompt = onDeviceTaskPrompt(
      'a new version of Para schedule it for tomorrow at 11 am',
      NOW,
    );
    expect(prompt).toContain('2026-11-10');
    expect(prompt).toContain('Asia/Kolkata');
    expect(prompt).toContain(
      'a new version of Para schedule it for tomorrow at 11 am',
    );
  });
});
