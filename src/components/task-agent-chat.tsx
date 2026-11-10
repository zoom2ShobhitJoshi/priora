'use client';

import {useEffectEvent, useState, useTransition} from 'react';
import {Mic} from 'lucide-react';
import {askTaskAgentAction} from '@/app/actions/agent';
import {createDictatedTaskAction} from '@/app/actions/tasks';
import {SpokenChangeCard} from '@/components/spoken-change-card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {PriorityPicker} from '@/components/priority-picker';
import {Textarea} from '@/components/ui/textarea';
import {
  reminderTimeFromAmbiguous,
  type DictatedTaskDraft,
} from '@/lib/agent/dictate';
import type {SpokenChangeDraft} from '@/lib/agent/spoken-change';
import type {TaskPriority} from '@/lib/priority';
import {useSpeechInput} from '@/components/use-speech-input';

type DraftState = 'open' | 'saved' | 'discarded';

type ChatMessage = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  shareable?: boolean;
  draft?: DictatedTaskDraft;
  draftState?: DraftState;
  change?: SpokenChangeDraft;
  changeState?: DraftState;
  saveError?: string;
};

const SUGGESTIONS = [
  'add ship the invoice tomorrow at 4pm high',
  'move ',
  'reschedule ',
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
      text:
        'Ask about your tasks, add one, or move and reschedule a card. ' +
        'Try: move the invoice to in progress.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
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
          draft: reply.draft,
          draftState: reply.draft ? 'open' : undefined,
          change: reply.change,
          changeState: reply.change ? 'open' : undefined,
        },
      ]);
    });
  });

  const speech = useSpeechInput({
    onPartial: (text) => setDraft(text),
    onFinal: (text) => send(text),
  });

  function updateMessage(id: string, patch: Partial<ChatMessage>) {
    setMessages((prev) =>
      prev.map((message) =>
        message.id === id ? {...message, ...patch} : message,
      ),
    );
  }

  async function saveDraft(id: string, task: DictatedTaskDraft) {
    setSavingId(id);
    updateMessage(id, {saveError: undefined});
    try {
      await createDictatedTaskAction({
        title: task.title,
        notes: task.notes || undefined,
        priority: task.priority,
        reminderDate: task.reminderDate || undefined,
        reminderTime: task.reminderTime || undefined,
      });
      updateMessage(id, {draftState: 'saved'});
    } catch {
      updateMessage(id, {saveError: 'Could not save that card.'});
    } finally {
      setSavingId(null);
    }
  }

  async function copyReport(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--surface-muted)]"
            onClick={() => {
              if (suggestion.endsWith(' ')) {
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

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--surface)]/90 p-3">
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
            {message.draft && message.draftState ? (
              <DictatedDraftCard
                draft={message.draft}
                state={message.draftState}
                pending={savingId === message.id}
                saveError={message.saveError}
                onChange={(next) => updateMessage(message.id, {draft: next})}
                onSave={() => saveDraft(message.id, message.draft!)}
                onDiscard={() =>
                  updateMessage(message.id, {draftState: 'discarded'})
                }
              />
            ) : null}
            {message.change && message.changeState ? (
              <SpokenChangeCard
                change={message.change}
                state={message.changeState}
                onChange={(next) => updateMessage(message.id, {change: next})}
                onState={(changeState) =>
                  updateMessage(message.id, {changeState})
                }
              />
            ) : null}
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
          speech.stop({discard: true});
          send(draft);
        }}
      >
        <label className="flex-1 space-y-1 text-xs text-[var(--muted)]">
          Message
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            placeholder="e.g. add ship the invoice tomorrow at 4pm high"
            className="min-h-16"
          />
        </label>
        {speech.supported ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={speech.toggle}
          >
            <Mic className="h-4 w-4" />
            {speech.listening ? 'Stop' : 'Talk'}
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="accent"
          disabled={pending || !draft.trim()}
        >
          Ask
        </Button>
      </form>
      {speech.listening ? (
        <p className="text-xs text-[var(--muted)]">
          Listening…
        </p>
      ) : null}
      {speech.error ? (
        <p className="text-xs text-[var(--accent)]">{speech.error}</p>
      ) : null}
    </div>
  );
}

function DictatedDraftCard({
  draft,
  state,
  pending,
  saveError,
  onChange,
  onSave,
  onDiscard,
}: {
  draft: DictatedTaskDraft;
  state: DraftState;
  pending: boolean;
  saveError?: string;
  onChange: (draft: DictatedTaskDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const titleMissing = draft.title.trim() === '';
  const ampmOpen =
    draft.warnings.includes('missing_ampm') && !draft.reminderTime;
  const canSave = !titleMissing && !ampmOpen && !pending;

  if (state === 'saved') {
    return <p className="mt-2 text-xs">Added to Todo.</p>;
  }
  if (state === 'discarded') {
    return <p className="mt-2 text-xs">Discarded. Nothing was saved.</p>;
  }

  return (
    <div className="mt-3 space-y-3">
      <label className="block space-y-1 text-xs text-[var(--muted)]">
        Title
        <Input
          value={draft.title}
          onChange={(event) => onChange({...draft, title: event.target.value})}
        />
      </label>
      <label className="block space-y-1 text-xs text-[var(--muted)]">
        Notes
        <Textarea
          rows={2}
          value={draft.notes}
          onChange={(event) => onChange({...draft, notes: event.target.value})}
        />
      </label>
      <PriorityPicker
        value={draft.priority}
        onSelect={(priority: TaskPriority) => onChange({...draft, priority})}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Reminder date
          <Input
            type="date"
            value={draft.reminderDate ?? ''}
            onChange={(event) =>
              onChange({
                ...draft,
                reminderDate: event.target.value || null,
              })
            }
          />
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Reminder time
          <Input
            type="time"
            value={draft.reminderTime ?? ''}
            onChange={(event) => {
              const reminderTime = event.target.value || null;
              onChange({
                ...draft,
                reminderTime,
                warnings: reminderTime
                  ? draft.warnings.filter(
                      (warning) => warning !== 'missing_ampm',
                    )
                  : draft.warnings,
              });
            }}
          />
        </label>
      </div>
      {draft.ambiguousTime && !draft.reminderTime ? (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onChange({
                ...draft,
                reminderTime: reminderTimeFromAmbiguous(
                  draft.ambiguousTime!,
                  'am',
                ),
                warnings: draft.warnings.filter(
                  (warning) => warning !== 'missing_ampm',
                ),
              })
            }
          >
            AM
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onChange({
                ...draft,
                reminderTime: reminderTimeFromAmbiguous(
                  draft.ambiguousTime!,
                  'pm',
                ),
                warnings: draft.warnings.filter(
                  (warning) => warning !== 'missing_ampm',
                ),
              })
            }
          >
            PM
          </Button>
        </div>
      ) : null}
      {titleMissing ? (
        <p className="text-xs">Add a title before saving.</p>
      ) : null}
      {ampmOpen ? (
        <p className="text-xs">Choose am or pm to set the reminder.</p>
      ) : null}
      {draft.warnings.includes('skipped_date') ? (
        <p className="text-xs">I skipped a date I could not read.</p>
      ) : null}
      {saveError ? <p className="text-xs">{saveError}</p> : null}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="accent"
          disabled={!canSave}
          onClick={onSave}
        >
          Add to Todo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDiscard}
        >
          Discard
        </Button>
      </div>
    </div>
  );
}
