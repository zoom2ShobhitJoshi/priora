import {describe, expect, it} from 'vitest';
import {parseAgentIntent} from '@/lib/agent/intents';

const NOW = {
  now: new Date('2026-11-10T04:30:00.000Z'),
  zone: 'Asia/Kolkata',
};

describe('parseAgentIntent', () => {
  it('detects daily completed reports', () => {
    expect(parseAgentIntent('daily completed tasks', NOW)).toEqual({
      type: 'completed',
      period: 'day',
    });
    expect(parseAgentIntent('What did I finish today?', NOW)).toEqual({
      type: 'completed',
      period: 'day',
    });
  });

  it('detects weekly and monthly completed reports', () => {
    expect(parseAgentIntent('weekly completed list for my CEO', NOW)).toEqual({
      type: 'completed',
      period: 'week',
    });
    expect(parseAgentIntent('show monthly completed tasks', NOW)).toEqual({
      type: 'completed',
      period: 'month',
    });
  });

  it('extracts a search query for finding a task', () => {
    expect(parseAgentIntent('find task Ship reminder flow', NOW)).toEqual({
      type: 'search',
      query: 'Ship reminder flow',
    });
    expect(parseAgentIntent('where is payroll review', NOW)).toEqual({
      type: 'search',
      query: 'payroll review',
    });
  });

  it('detects board summary and help', () => {
    expect(parseAgentIntent('board summary', NOW)).toEqual({type: 'board_summary'});
    expect(parseAgentIntent('what can you do?', NOW)).toEqual({type: 'help'});
  });

  it('treats an add sentence as a task even when it says finish', () => {
    expect(parseAgentIntent('add finish the report', NOW)).toMatchObject({
      type: 'create',
      draft: {title: 'Finish the report', priority: 'MEDIUM'},
    });
  });

  it('returns unknown for empty or unrelated input', () => {
    expect(parseAgentIntent('', NOW)).toEqual({type: 'unknown'});
    expect(parseAgentIntent('tell me a joke', NOW)).toEqual({type: 'unknown'});
  });

  it('moves a card into a column', () => {
    expect(
      parseAgentIntent('move the invoice to in progress', NOW),
    ).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'IN_PROGRESS',
    });
    expect(parseAgentIntent('put payroll in progress', NOW)).toEqual({
      type: 'move',
      query: 'payroll',
      status: 'IN_PROGRESS',
    });
    expect(parseAgentIntent('move the invoice to todo', NOW)).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'TODO',
    });
  });

  it('moves a card when speech says it is no longer required', () => {
    expect(
      parseAgentIntent(
        "It mock the ship latest version of Priora Um it's no longer required",
        NOW,
      ),
    ).toEqual({
      type: 'move',
      query: 'ship latest version of Priora',
      status: 'NOT_REQUIRED',
    });
    expect(
      parseAgentIntent(
        'i do not need the ship latest version of Priora',
        NOW,
      ),
    ).toEqual({
      type: 'move',
      query: 'ship latest version of Priora',
      status: 'NOT_REQUIRED',
    });
    expect(
      parseAgentIntent(
        'Require the task marked the ship latest version of Priora',
        NOW,
      ),
    ).toMatchObject({
      type: 'move',
      status: 'NOT_REQUIRED',
      query: expect.stringContaining('ship latest version of Priora'),
    });
  });

  it('marks a card done when the sentence is polite or says has done', () => {
    expect(
      parseAgentIntent('please mark the invoice as not required', NOW),
    ).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'NOT_REQUIRED',
    });
    expect(
      parseAgentIntent(
        'Mark the ship latest version of Priora has done',
        NOW,
      ),
    ).toEqual({
      type: 'move',
      query: 'ship latest version of Priora',
      status: 'COMPLETED',
    });
  });

  it('marks a card done or not required', () => {
    expect(parseAgentIntent('mark the invoice done', NOW)).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'COMPLETED',
    });
    expect(parseAgentIntent('mark the invoice as done', NOW)).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'COMPLETED',
    });
    expect(parseAgentIntent('mark the invoice not required', NOW)).toEqual({
      type: 'move',
      query: 'invoice',
      status: 'NOT_REQUIRED',
    });
  });

  it('reschedules a card to a weekday and a clock time', () => {
    expect(
      parseAgentIntent('push the deploy to Friday at 4pm', NOW),
    ).toEqual({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: '2026-11-13',
      reminderTime: '16:00',
      ambiguousTime: null,
      warnings: [],
    });
    expect(
      parseAgentIntent('reschedule the deploy to Friday', NOW),
    ).toEqual({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: '2026-11-13',
      reminderTime: '09:30',
      ambiguousTime: null,
      warnings: [],
    });
  });

  it('keeps a bare hour ambiguous when rescheduling', () => {
    expect(
      parseAgentIntent('move the invoice to Friday at 4', NOW),
    ).toEqual({
      type: 'reschedule',
      query: 'invoice',
      reminderDate: '2026-11-13',
      reminderTime: null,
      ambiguousTime: {hour: 4, minute: 0},
      warnings: ['missing_ampm'],
    });
  });

  it('rolls a time-only reminder to tomorrow when that clock has passed', () => {
    expect(parseAgentIntent('push the deploy to 4pm', NOW)).toMatchObject({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: '2026-11-10',
      reminderTime: '16:00',
    });
    expect(parseAgentIntent('push the deploy to 9am', NOW)).toMatchObject({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: '2026-11-11',
      reminderTime: '09:00',
    });
  });

  it('reads a reminder phrase and leaves weekly reports alone', () => {
    expect(
      parseAgentIntent(
        'change the reminder for the deploy to tomorrow at 4pm',
        NOW,
      ),
    ).toMatchObject({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: '2026-11-11',
      reminderTime: '16:00',
    });
    expect(parseAgentIntent('weekly completed list for my CEO', NOW)).toEqual({
      type: 'completed',
      period: 'week',
    });
    expect(parseAgentIntent('what did I finish today?', NOW)).toEqual({
      type: 'completed',
      period: 'day',
    });
    expect(parseAgentIntent('push the deploy to next week', NOW)).toMatchObject({
      type: 'reschedule',
      query: 'deploy',
      reminderDate: null,
      reminderTime: null,
      warnings: ['skipped_date'],
    });
  });
});
