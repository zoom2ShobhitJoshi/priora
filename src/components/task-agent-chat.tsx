'use client';

import {useEffectEvent, useState, useTransition} from 'react';
import {askTaskAgentAction} from '@/app/actions/agent';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';

type ChatMessage = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  shareable?: boolean;
};

const SUGGESTIONS = [
  'what did I finish today?',
  'weekly completed list for my CEO',
  'show monthly completed tasks',
  'board summary',
  'find task ',
];

export function TaskAgentChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: 'Ask about your tasks — find one by name, or get a daily / weekly / monthly completed list you can copy for your CEO.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = useEffectEvent((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || pending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');

    startTransition(async () => {
      const reply = await askTaskAgentAction(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          text: reply.text,
          shareable: reply.shareable,
        },
      ]);
    });
  });

  async function copyReport(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="flex min-h-[70vh] flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--surface-muted)]"
            onClick={() => {
              if (suggestion === 'find task ') {
                setDraft(suggestion);
                return;
              }
              send(suggestion);
            }}
          >
            {suggestion.trim()}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)]/90 p-4 shadow-sm">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`max-w-[95%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
              message.role === 'user'
                ? 'ml-auto bg-[var(--ink)] text-[var(--surface)]'
                : 'bg-[var(--surface-muted)] text-[var(--ink)]'
            }`}
          >
            {message.text}
            {message.shareable ? (
              <div className="mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyReport(message.id, message.text)}
                >
                  {copiedId === message.id ? 'Copied' : 'Copy for CEO'}
                </Button>
              </div>
            ) : null}
          </div>
        ))}
        {pending ? (
          <p className="text-xs text-[var(--muted)]">Looking through your board…</p>
        ) : null}
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <label className="flex-1 space-y-1 text-xs text-[var(--muted)]">
          Message
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            placeholder="e.g. weekly completed list for my CEO"
            className="min-h-16"
          />
        </label>
        <Button type="submit" variant="accent" disabled={pending || !draft.trim()}>
          Ask
        </Button>
      </form>
    </div>
  );
}
