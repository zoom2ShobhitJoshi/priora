export type CompletedPeriod = 'day' | 'week' | 'month';

export type AgentIntent =
  | {type: 'help'}
  | {type: 'board_summary'}
  | {type: 'completed'; period: CompletedPeriod}
  | {type: 'search'; query: string}
  | {type: 'unknown'};

const SEARCH_PREFIX =
  /^(find(?:\s+task)?|search(?:\s+for)?|where\s+is|look(?:ing)?\s+for)\s+/i;

export function parseAgentIntent(raw: string): AgentIntent {
  const message = raw.trim().replace(/\s+/g, ' ');
  if (!message) {
    return {type: 'unknown'};
  }

  const lower = message.toLowerCase();

  if (
    /\b(help|what can you|how do i|commands)\b/.test(lower) ||
    lower === '?'
  ) {
    return {type: 'help'};
  }

  if (
    /\b(board summary|status of (my )?board|what('?s| is) on my board|overview)\b/.test(
      lower,
    )
  ) {
    return {type: 'board_summary'};
  }

  const completed =
    /\b(completed|completion|finished|finish|done)\b/.test(lower) ||
    /\bwhat did i (finish|complete|do)\b/.test(lower);

  if (completed) {
    if (/\b(month|monthly)\b/.test(lower)) {
      return {type: 'completed', period: 'month'};
    }
    if (/\b(week|weekly)\b/.test(lower)) {
      return {type: 'completed', period: 'week'};
    }
    if (/\b(today|daily|day)\b/.test(lower)) {
      return {type: 'completed', period: 'day'};
    }
  }

  const searchMatch = message.match(SEARCH_PREFIX);
  if (searchMatch) {
    const query = message.slice(searchMatch[0].length).trim();
    if (query) {
      return {type: 'search', query};
    }
  }

  return {type: 'unknown'};
}

export const AGENT_HELP_TEXT = `I can answer questions about **your** Priora tasks:

- **Find a task** — e.g. \`find payroll review\`
- **Daily completed** — e.g. \`what did I finish today?\`
- **Weekly completed** — e.g. \`weekly completed list for my CEO\`
- **Monthly completed** — e.g. \`show monthly completed tasks\`
- **Board summary** — e.g. \`board summary\`

Completed reports are markdown you can copy and share. Times use **IST**.`;
