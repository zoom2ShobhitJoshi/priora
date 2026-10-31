import {
  AGENT_HELP_TEXT,
  parseAgentIntent,
} from '@/lib/agent/intents';
import {
  formatBoardSummary,
  formatCompletedReport,
  formatSearchReply,
} from '@/lib/agent/format';
import {
  boardStatusCounts,
  listCompletedInPeriod,
  searchUserTasks,
} from '@/lib/agent/tools';

export type AgentReply = {
  text: string;
  shareable: boolean;
};

export async function runTaskAgent(
  userId: string,
  message: string,
  now: Date = new Date(),
): Promise<AgentReply> {
  const intent = parseAgentIntent(message);

  switch (intent.type) {
    case 'help':
      return {text: AGENT_HELP_TEXT, shareable: false};

    case 'board_summary': {
      const counts = await boardStatusCounts(userId);
      return {text: formatBoardSummary(counts), shareable: false};
    }

    case 'completed': {
      const {tasks, range} = await listCompletedInPeriod(
        userId,
        intent.period,
        now,
      );
      return {
        text: formatCompletedReport(tasks, {
          period: intent.period,
          label: range.label,
        }),
        shareable: true,
      };
    }

    case 'search': {
      const tasks = await searchUserTasks(userId, intent.query);
      return {
        text: formatSearchReply(intent.query, tasks),
        shareable: false,
      };
    }

    default:
      return {
        text: `I didn’t catch that.\n\n${AGENT_HELP_TEXT}`,
        shareable: false,
      };
  }
}
