import {describe, expect, it} from 'vitest';
import {parseAgentIntent} from '@/lib/agent/intents';

describe('parseAgentIntent', () => {
  it('detects daily completed reports', () => {
    expect(parseAgentIntent('daily completed tasks')).toEqual({
      type: 'completed',
      period: 'day',
    });
    expect(parseAgentIntent('What did I finish today?')).toEqual({
      type: 'completed',
      period: 'day',
    });
  });

  it('detects weekly and monthly completed reports', () => {
    expect(parseAgentIntent('weekly completed list for my CEO')).toEqual({
      type: 'completed',
      period: 'week',
    });
    expect(parseAgentIntent('show monthly completed tasks')).toEqual({
      type: 'completed',
      period: 'month',
    });
  });

  it('extracts a search query for finding a task', () => {
    expect(parseAgentIntent('find task Ship reminder flow')).toEqual({
      type: 'search',
      query: 'Ship reminder flow',
    });
    expect(parseAgentIntent('where is payroll review')).toEqual({
      type: 'search',
      query: 'payroll review',
    });
  });

  it('detects board summary and help', () => {
    expect(parseAgentIntent('board summary')).toEqual({type: 'board_summary'});
    expect(parseAgentIntent('what can you do?')).toEqual({type: 'help'});
  });

  it('returns unknown for empty or unrelated input', () => {
    expect(parseAgentIntent('')).toEqual({type: 'unknown'});
    expect(parseAgentIntent('tell me a joke')).toEqual({type: 'unknown'});
  });
});
