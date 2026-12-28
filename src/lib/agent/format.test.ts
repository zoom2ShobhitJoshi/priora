import {describe, expect, it} from 'vitest';
import {
  formatBoardSummary,
  formatCompletedReport,
  formatSearchReply,
} from '@/lib/agent/format';
import {TASK_STATUS} from '@/lib/constants';

const sample = {
  id: '1',
  title: 'Ship reminder flow',
  notes: 'Ready for CEO update',
  status: TASK_STATUS.COMPLETED,
  completedAt: new Date('2026-10-29T04:00:00.000Z'),
};

describe('formatCompletedReport', () => {
  it('builds a shareable CEO markdown report', () => {
    const text = formatCompletedReport([sample], {
      period: 'week',
      label: 'Week of 26 Oct – 1 Nov 2026 (IST)',
      zone: 'Asia/Kolkata',
    });
    expect(text).toContain('# Completed tasks');
    expect(text).toContain('Week of 26 Oct');
    expect(text).toContain('1. Ship reminder flow');
    expect(text).toContain('Ready for CEO update');
    expect(text).toContain('Generated from Priora');
  });

  it('notes when nothing was completed', () => {
    const text = formatCompletedReport([], {
      period: 'day',
      label: '29 Oct 2026 (IST)',
      zone: 'Asia/Kolkata',
    });
    expect(text).toContain('No completed tasks');
  });
});

describe('formatSearchReply', () => {
  it('lists matching tasks with status', () => {
    const text = formatSearchReply('reminder', [
      {...sample, status: TASK_STATUS.IN_PROGRESS, completedAt: null},
    ]);
    expect(text).toContain('Ship reminder flow');
    expect(text).toContain('In Progress');
  });
});

describe('formatBoardSummary', () => {
  it('counts columns for a status snapshot', () => {
    const text = formatBoardSummary({
      todo: 2,
      inProgress: 1,
      completed: 4,
    });
    expect(text).toContain('Todo: 2');
    expect(text).toContain('In Progress: 1');
    expect(text).toContain('Completed: 4');
  });
});
