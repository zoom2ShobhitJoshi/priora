'use server';

import {runTaskAgent, type AgentReply} from '@/lib/agent/run';
import {requireUserId} from '@/lib/session';
import {SENTENCE_MAX} from '@/lib/text-limits';
import {clockOf} from '@/lib/user-account';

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
  if (trimmed.length > SENTENCE_MAX) {
    return {
      text: `That is too long for me. Keep it under ${SENTENCE_MAX} characters.`,
      shareable: false,
    };
  }
  return runTaskAgent(userId, trimmed, await clockOf(userId));
}
