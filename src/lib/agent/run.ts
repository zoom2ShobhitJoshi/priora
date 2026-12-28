import {
  formatDictatedTaskReply,
  type DictatedTaskDraft,
} from '@/lib/agent/dictate';
import {
  AGENT_HELP_TEXT,
  parseAgentIntent,
} from '@/lib/agent/intents';
import {
  formatBoardSummary,
  formatCompletedReport,
  formatSearchReply,
} from '@/lib/agent/format';
import {planSpokenChange, type SpokenChangeDraft} from '@/lib/agent/spoken-change';
import {
  boardStatusCounts,
  listTasksForSpeech,
  listCompletedInPeriod,
  searchUserTasks,
} from '@/lib/agent/tools';
import type {Clock} from '@/lib/time-zone';

export type AgentReply = {
  text: string;
  shareable: boolean;
  draft?: DictatedTaskDraft;
  change?: SpokenChangeDraft;
};

export async function runTaskAgent(
  userId: string,
  message: string,
  clock: Clock,
): Promise<AgentReply> {
  const intent = parseAgentIntent(message, clock);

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
        clock,
      );
      return {
        text: formatCompletedReport(tasks, {
          period: intent.period,
          label: range.label,
          zone: clock.zone,
        }),
        shareable: true,
      };
    }

    case 'create':
      return {
        text: formatDictatedTaskReply(intent.draft, clock.zone),
        shareable: false,
        draft: intent.draft,
      };

    case 'move':
    case 'reschedule': {
      const tasks = await listTasksForSpeech(userId);
      const planned = planSpokenChange(
        intent,
        tasks,
        clock.zone,
        message,
      );
      return {text: planned.text, shareable: false, change: planned.change};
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
