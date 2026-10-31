'use server';

import {runTaskAgent, type AgentReply} from '@/lib/agent/run';
import {requireUserId} from '@/lib/session';

export async function askTaskAgentAction(
  message: string,
): Promise<AgentReply> {
  const userId = await requireUserId();
  const trimmed = message.trim();
  if (!trimmed) {
    return {
      text: 'Ask me about a task, or request a daily / weekly / monthly completed list.',
      shareable: false,
    };
  }
  return runTaskAgent(userId, trimmed);
}
