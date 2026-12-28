import {describe, expect, it} from 'vitest';
import {
  formatDictatedTaskReply,
  parseDictatedTask,
  parseTaskFormDictation,
  splitSpeechCommand,
} from '@/lib/agent/dictate';

/** Tuesday 10 November 2026, 10:00 IST. */
const NOW = {
  now: new Date('2026-11-10T04:30:00.000Z'),
  zone: 'Asia/Kolkata',
};

describe('parseDictatedTask', () => {
  it('reads a full sentence into title, notes, priority, and reminder', () => {
    expect(
      parseDictatedTask(
        'Add ship the invoice. Notes send it before the standup. Priority high. Remind me tomorrow at 4 pm.',
        NOW,
      ),
    ).toEqual({
      title: 'Ship the invoice',
      notes: 'send it before the standup',
      priority: 'HIGH',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
      warnings: [],
      ambiguousTime: null,
    });
  });

  it('creates a medium todo with no reminder from a title only', () => {
    expect(parseDictatedTask('Add ship the invoice', NOW)).toEqual({
      title: 'Ship the invoice',
      notes: '',
      priority: 'MEDIUM',
      reminderDate: null,
      reminderTime: null,
      warnings: [],
      ambiguousTime: null,
    });
  });

  it('reads tomorrow at 4 pm as high', () => {
    expect(
      parseDictatedTask('add ship the invoice tomorrow at 4 pm high', NOW),
    ).toMatchObject({
      title: 'Ship the invoice',
      priority: 'HIGH',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
      warnings: [],
    });
  });

  it('uses 9:30 IST on the next Friday when no time is spoken', () => {
    expect(
      parseDictatedTask('remind me to call the CEO Friday', NOW),
    ).toMatchObject({
      title: 'Call the CEO',
      priority: 'MEDIUM',
      reminderDate: '2026-11-13',
      reminderTime: '09:30',
      warnings: [],
    });
  });

  it('keeps notes when no reminder is spoken', () => {
    expect(
      parseDictatedTask(
        'add ship the invoice. notes send it before the standup',
        NOW,
      ),
    ).toMatchObject({
      title: 'Ship the invoice',
      notes: 'send it before the standup',
      reminderDate: null,
    });
  });

  it('warns when the title is missing', () => {
    expect(parseDictatedTask('add tomorrow', NOW)).toMatchObject({
      title: '',
      reminderDate: '2026-11-11',
      reminderTime: '09:30',
      warnings: ['missing_title'],
    });
  });

  it('leaves the reminder unset when am or pm is missing', () => {
    expect(
      parseDictatedTask('add ship the invoice tomorrow at 4', NOW),
    ).toMatchObject({
      title: 'Ship the invoice',
      reminderDate: '2026-11-11',
      reminderTime: null,
      warnings: ['missing_ampm'],
      ambiguousTime: {hour: 4, minute: 0},
    });
  });

  it('skips a date it cannot read and still returns the title', () => {
    expect(parseDictatedTask('add ship the invoice next week', NOW)).toEqual({
      title: 'Ship the invoice',
      notes: '',
      priority: 'MEDIUM',
      reminderDate: null,
      reminderTime: null,
      warnings: ['skipped_date'],
      ambiguousTime: null,
    });
    expect(parseDictatedTask('add ship the invoice on 05/11', NOW)).toMatchObject(
      {
        title: 'Ship the invoice',
        reminderDate: null,
        warnings: ['skipped_date'],
      },
    );
  });

  it('rolls a weekday to next week when that time today has passed', () => {
    const fridayEvening = {...NOW, now: new Date('2026-11-13T12:30:00.000Z')};
    expect(
      parseDictatedTask('add call Friday at 4 pm', fridayEvening),
    ).toMatchObject({
      reminderDate: '2026-11-20',
      reminderTime: '16:00',
    });
  });

  it('reads a calendar day and a 24-hour time', () => {
    expect(
      parseDictatedTask('add pay rent on 15 November at 16:00', NOW),
    ).toMatchObject({
      title: 'Pay rent',
      reminderDate: '2026-11-15',
      reminderTime: '16:00',
      warnings: [],
    });
  });

  it('lists the draft and says nothing is saved yet', () => {
    const draft = parseDictatedTask('Add ship the invoice', NOW);
    expect(formatDictatedTaskReply(draft!, NOW.zone)).toBe(
      [
        'Here is the card I heard. Nothing is saved yet.',
        'Title: Ship the invoice',
        'Notes: none',
        'Priority: Medium',
        'Reminder: No reminder',
      ].join('\n'),
    );
  });

  it('moves reminder date and time labels out of the title', () => {
    expect(
      parseTaskFormDictation(
        'Ship the latest version of Priora with the reminder date as tomorrow and the reminder time as 11',
        NOW,
      ),
    ).toMatchObject({
      title: 'Ship the latest version of Priora',
      reminderDate: '2026-11-11',
      reminderTime: null,
      ambiguousTime: {hour: 11, minute: 0},
      warnings: ['missing_ampm'],
    });
    expect(
      parseTaskFormDictation(
        'Ship the latest version of Priora with the reminder date as 15 November and the reminder time as 11 am',
        NOW,
      ),
    ).toMatchObject({
      title: 'Ship the latest version of Priora',
      reminderDate: '2026-11-15',
      reminderTime: '11:00',
      warnings: [],
    });
  });

  it('fills priority and reminder from a spoken sentence', () => {
    expect(
      parseTaskFormDictation(
        'ship the invoice tomorrow at 4 p.m. high',
        NOW,
      ),
    ).toMatchObject({
      title: 'Ship the invoice',
      priority: 'HIGH',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
      warnings: [],
    });
    expect(
      parseTaskFormDictation('ship the invoice tomorrow at four pm high', NOW),
    ).toMatchObject({
      title: 'Ship the invoice',
      priority: 'HIGH',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
    });
  });

  it('fills the add form when the sentence has no add prefix', () => {
    expect(
      parseTaskFormDictation('ship the invoice tomorrow at 4 pm high', NOW),
    ).toEqual(
      parseDictatedTask('add ship the invoice tomorrow at 4 pm high', NOW),
    );
  });

  it('drops a pause filler from the title', () => {
    expect(
      parseTaskFormDictation('Ship the newest version of Priora uh', NOW),
    ).toMatchObject({
      title: 'Ship the newest version of Priora',
    });
    expect(
      parseTaskFormDictation(
        'Ship uh the newest um version of Priora',
        NOW,
      ),
    ).toMatchObject({
      title: 'Ship the newest version of Priora',
    });
  });

  it('ends a take when you say stop, submit, or add to todo', () => {
    expect(splitSpeechCommand('ship the invoice tomorrow stop')).toEqual({
      body: 'ship the invoice tomorrow',
      command: 'stop',
    });
    expect(splitSpeechCommand('ship the invoice submit')).toEqual({
      body: 'ship the invoice',
      command: 'submit',
    });
    expect(splitSpeechCommand('ship the invoice add to todo')).toEqual({
      body: 'ship the invoice',
      command: 'submit',
    });
    expect(splitSpeechCommand('ship the invoice add to to do')).toEqual({
      body: 'ship the invoice',
      command: 'submit',
    });
    expect(splitSpeechCommand('stop the release tomorrow')).toEqual({
      body: 'stop the release tomorrow',
      command: null,
    });
  });

  it('turns a scheduling sentence into a clean title', () => {
    expect(
      parseTaskFormDictation(
        'a new version of Para schedule it for tomorrow at 11 am',
        NOW,
      ),
    ).toMatchObject({
      title: 'A new version of Priora',
      reminderDate: '2026-11-11',
      reminderTime: '11:00',
      warnings: [],
    });
  });

  it('keeps schedule when it is the task itself', () => {
    expect(
      parseTaskFormDictation('schedule a meeting tomorrow at 4 pm', NOW),
    ).toMatchObject({
      title: 'Schedule a meeting',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
    });
  });

  it('returns null when the sentence is not a create', () => {
    expect(parseDictatedTask('what did I finish today?', NOW)).toBeNull();
    expect(parseDictatedTask('call mom tomorrow', NOW)).toBeNull();
  });
});

describe('time zones', () => {
  it('reads "tomorrow" and a passed hour on the clock of the person', () => {
    // 10:00 on Tuesday in India is still Monday evening in New York.
    const newYork = {...NOW, zone: 'America/New_York'};
    expect(parseDictatedTask('add call tomorrow at 5 pm', NOW)).toMatchObject({
      reminderDate: '2026-11-11',
    });
    expect(
      parseDictatedTask('add call tomorrow at 5 pm', newYork),
    ).toMatchObject({reminderDate: '2026-11-10', reminderTime: '17:00'});
  });
});
