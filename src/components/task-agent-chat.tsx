'use client';

import {useEffect, useRef, useState, useTransition} from 'react';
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
import {NOTES_MAX, SENTENCE_MAX, TITLE_MAX} from '@/lib/text-limits';
import {TASK_ACTION_FAILED} from '@/components/use-task-action';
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
  const list = useRef<HTMLDivElement>(null);

  // Keeps the newest message in view.
  useEffect(() => {
    list.current?.scrollTo({top: list.current.scrollHeight});
  }, [messages.length, pending]);

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;

    setMessages((prev) => [
      ...prev,
      {id: `u-${prev.length}`, role: 'user', text: trimmed},
    ]);
    setDraft('');

    startTransition(async () => {
      let reply: Awaited<ReturnType<typeof askTaskAgentAction>>;
      try {
        reply = await askTaskAgentAction(trimmed);
      } catch {
        reply = {
          text: 'That did not go through. Check your connection and try again.',
          shareable: false,
        };
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${prev.length}`,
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
  }

  const speech = useSpeechInput({
    screen: 'chat',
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
      updateMessage(id, {saveError: TASK_ACTION_FAILED});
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
      <div className="-mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="min-h-8 shrink-0 pointer-coarse:min-h-11 rounded-full bg-[var(--pale)] px-3 text-left text-xs font-semibold whitespace-nowrap text-[var(--ink)]"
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

      <div
        ref={list}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain py-2"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm wrap-anywhere whitespace-pre-wrap ${
              message.role === 'user'
                ? 'ml-auto rounded-br-[5px] bg-[var(--hero)] text-white dark:bg-[var(--surface-muted)]'
                : 'mr-auto rounded-bl-[5px] bg-[var(--pale)] text-[var(--ink)]'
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
            maxLength={SENTENCE_MAX}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            placeholder="e.g. add ship the invoice tomorrow at 4pm high"
            className="min-h-16"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={speech.toggle}
        >
          <Mic className="h-4 w-4" />
          {speech.listening ? 'Stop' : 'Talk'}
        </Button>
        <Button
          type="submit"
          variant="accent"
          disabled={pending || !draft.trim()}
        >
          Ask
        </Button>
      </form>
      {/* Always there, so the box above does not move when it fills. */}
      <div className="min-h-4 text-xs">
        {speech.listening ? (
          <p className="text-[var(--muted)]">Listening…</p>
        ) : null}
        {speech.error ? (
          <p role="alert" className="text-[var(--danger)]">
            {speech.error}
          </p>
        ) : null}
      </div>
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
          maxLength={TITLE_MAX}
          aria-invalid={titleMissing}
          onChange={(event) => onChange({...draft, title: event.target.value})}
        />
        {titleMissing ? (
          <span role="alert" className="block text-[var(--danger)]">
            Add a title before saving.
          </span>
        ) : null}
      </label>
      <label className="block space-y-1 text-xs text-[var(--muted)]">
        Notes
        <Textarea
          rows={2}
          value={draft.notes}
          maxLength={NOTES_MAX}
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
      {ampmOpen ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          Choose am or pm to set the reminder.
        </p>
      ) : null}
      {draft.warnings.includes('skipped_date') ? (
        <p className="text-xs">I skipped a date I could not read.</p>
      ) : null}
      {saveError ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {saveError}
        </p>
      ) : null}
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
