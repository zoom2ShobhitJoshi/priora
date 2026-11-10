'use server';

import type {DictatedTaskDraft} from '@/lib/agent/dictate';
import {cleanWithGemini} from '@/lib/agent/gemini-task';
import {parseAgentIntent} from '@/lib/agent/intents';
import {
  applyGeminiChoice,
  planSpokenChange,
  type SpokenChangeDraft,
} from '@/lib/agent/spoken-change';
import {listTasksForSpeech} from '@/lib/agent/tools';
import {requireUserId} from '@/lib/session';

export type SpokenInterpretation =
  | {kind: 'create'; draft: DictatedTaskDraft}
  | {kind: 'change'; text: string; change?: SpokenChangeDraft}
  | {kind: 'none'};

export async function interpretSpokenAction(
  sentence: string,
): Promise<SpokenInterpretation> {
  const userId = await requireUserId();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {kind: 'none'};
  }
  const tasks = await listTasksForSpeech(userId);
  const turn = await cleanWithGemini(sentence, new Date(), {
    apiKey,
    cards: tasks.slice(0, 60),
  });
  if (!turn) {
    return {kind: 'none'};
  }
  if (turn.action === 'create') {
    const intent = parseAgentIntent(sentence);
    if (intent.type === 'move' || intent.type === 'reschedule') {
      const planned = planSpokenChange(intent, tasks, sentence);
      return {kind: 'change', text: planned.text, change: planned.change};
    }
    return {kind: 'create', draft: turn.draft};
  }
  const planned = applyGeminiChoice(turn, tasks, sentence);
  if (!planned) {
    return {kind: 'none'};
  }
  return {kind: 'change', text: planned.text, change: planned.change};
}
