import {describe, expect, it} from 'vitest';
import {
  applyGeminiChoice,
  planSpokenChange,
  matchSpokenTasks,
} from '@/lib/agent/spoken-change';
import type {AgentIntent} from '@/lib/agent/intents';

const invoice = {
  id: 'invoice',
  title: 'Ship the invoice',
  status: 'TODO',
};
const review = {
  id: 'review',
  title: 'Invoice review',
  status: 'IN_PROGRESS',
};
const done = {
  id: 'done',
  title: 'Ship the invoice',
  status: 'COMPLETED',
};

const ZONE = 'Asia/Kolkata';

describe('matchSpokenTasks', () => {
  it('prefers one active card when a completed card has the same title', () => {
    expect(matchSpokenTasks([done, invoice], 'invoice')).toEqual([invoice]);
  });

  it('returns every active card when the words match more than one', () => {
    expect(matchSpokenTasks([invoice, review], 'invoice')).toEqual([
      invoice,
      review,
    ]);
  });

  it('picks the closer title when a mistaken card also contains the phrase', () => {
    const real = {
      id: 'real',
      title: 'Ship the latest version of Priora with Google Gemini AI',
      status: 'TODO',
    };
    const mistaken = {
      id: 'mistaken',
      title: 'Mark the ship latest version of Priora with Google Gemini AI',
      status: 'COMPLETED',
    };
    expect(
      matchSpokenTasks([mistaken, real], 'ship latest version of Priora'),
    ).toEqual([real]);
  });

  it('matches a card when small words sit between the spoken words', () => {
    const priora = {
      id: 'priora',
      title: 'Ship the latest version of Priora with Google Gemini AI',
      status: 'TODO',
    };
    const other = {
      id: 'other',
      title: 'A new version of Priora',
      status: 'COMPLETED',
    };
    expect(
      matchSpokenTasks([other, priora], 'ship latest version of Priora'),
    ).toEqual([priora]);
  });

  it('returns an exact title when other cards only contain the words', () => {
    expect(
      matchSpokenTasks(
        [invoice, {id: 'exact', title: 'Invoice', status: 'TODO'}],
        'invoice',
      ),
    ).toEqual([{id: 'exact', title: 'Invoice', status: 'TODO'}]);
  });
});

describe('planSpokenChange', () => {
  const move: AgentIntent = {
    type: 'move',
    query: 'invoice',
    status: 'IN_PROGRESS',
  };

  it('moves the card id the model chose', () => {
    const already = {
      id: 'real',
      title: 'Ship the latest version of Priora with Google Gemini AI',
      status: 'NOT_REQUIRED',
    };
    const named = {
      id: 'named',
      title: 'Mark the ship latest version of Priora with Google Gemini AI',
      status: 'TODO',
    };
    const planned = applyGeminiChoice(
      {
        action: 'move',
        taskId: 'named',
        query: '',
        status: 'NOT_REQUIRED',
      },
      [already, named],
      ZONE,
      'I do not need the mark one anymore',
    );
    expect(planned?.change).toMatchObject({
      taskId: 'named',
      status: 'NOT_REQUIRED',
    });
  });

  it('moves the card that includes the spoken word mark', () => {
    const already = {
      id: 'real',
      title: 'Ship the latest version of Priora with Google Gemini AI',
      status: 'NOT_REQUIRED',
    };
    const named = {
      id: 'named',
      title: 'Mark the ship latest version of Priora with Google Gemini AI',
      status: 'TODO',
    };
    const heard =
      'Mark the ship latest version of Priora with Google Gemini AI is not required';
    const planned = planSpokenChange(
      {
        type: 'move',
        query: 'ship latest version of Priora with Google Gemini AI',
        status: 'NOT_REQUIRED',
      },
      [already, named],
      ZONE,
      heard,
    );
    expect(planned.change).toMatchObject({
      taskId: 'named',
      status: 'NOT_REQUIRED',
    });
  });

  it('asks to confirm one move and does not change a card already there', () => {
    expect(planSpokenChange(move, [invoice], ZONE).change).toMatchObject({
      taskId: 'invoice',
      kind: 'move',
      status: 'IN_PROGRESS',
    });
    expect(planSpokenChange(move, [invoice], ZONE).text).toContain(
      'Ship the invoice',
    );

    const already: AgentIntent = {
      type: 'move',
      query: 'invoice',
      status: 'IN_PROGRESS',
    };
    expect(planSpokenChange(already, [review], ZONE)).toEqual({
      text: '“Invoice review” is already in In Progress.',
    });
  });

  it('lists several matches and refuses a reminder on a finished card', () => {
    const listed = planSpokenChange(move, [invoice, review], ZONE);
    expect(listed.change).toBeUndefined();
    expect(listed.text).toContain('Ship the invoice');
    expect(listed.text).toContain('Invoice review');

    const reschedule: AgentIntent = {
      type: 'reschedule',
      query: 'invoice',
      reminderDate: '2026-11-13',
      reminderTime: '16:00',
      ambiguousTime: null,
      warnings: [],
    };
    expect(planSpokenChange(reschedule, [done], ZONE)).toEqual({
      text: '“Ship the invoice” is Completed, so it can’t take a new reminder.',
    });
  });

  it('confirms a reminder and waits for am or pm when the hour is bare', () => {
    const ready: AgentIntent = {
      type: 'reschedule',
      query: 'invoice',
      reminderDate: '2026-11-13',
      reminderTime: '16:00',
      ambiguousTime: null,
      warnings: [],
    };
    expect(planSpokenChange(ready, [invoice], ZONE).text).toContain(
      '13 Nov 2026, 4:00 PM IST',
    );

    const bare: AgentIntent = {
      type: 'reschedule',
      query: 'invoice',
      reminderDate: '2026-11-13',
      reminderTime: null,
      ambiguousTime: {hour: 4, minute: 0},
      warnings: ['missing_ampm'],
    };
    const planned = planSpokenChange(bare, [invoice], ZONE);
    expect(planned.change?.ambiguousTime).toEqual({hour: 4, minute: 0});
    expect(planned.text).toContain('Choose am or pm');
  });

  it('does not confirm a reminder when the date cannot be read', () => {
    const intent: AgentIntent = {
      type: 'reschedule',
      query: 'invoice',
      reminderDate: null,
      reminderTime: null,
      ambiguousTime: null,
      warnings: ['skipped_date'],
    };
    const planned = planSpokenChange(intent, [invoice], ZONE);
    expect(planned.change).toBeUndefined();
    expect(planned.text).toContain('could not read a date');
  });

  it('says when no card matches', () => {
    expect(planSpokenChange(move, [], ZONE).text).toBe(
      'No card matched “invoice”.',
    );
  });
});
