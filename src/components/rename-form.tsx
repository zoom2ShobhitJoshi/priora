'use client';

import {Mic} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {renameTaskAction} from '@/app/actions/tasks';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useAutoClear} from '@/components/use-auto-clear';
import {useSpeechInput} from '@/components/use-speech-input';
import {polishTitle} from '@/lib/agent/dictate';
import {editTitleBySpeech} from '@/lib/agent/title-edit';
import {messageMs} from '@/lib/message-time';
import {TITLE_MAX} from '@/lib/text-limits';
import {cn} from '@/lib/utils';

type RenameFormProps = {
  taskId: string;
  title: string;
  onClose: () => void;
};

type Notice = {
  text: string;
  action?: string;
  title?: string;
  /** Waits for an answer instead of clearing by itself. */
  stays?: boolean;
};

export function RenameForm({taskId, title, onClose}: RenameFormProps) {
  const [value, setValue] = useState(title);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [heard, setHeard] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeHold = useAutoClear(
    notice,
    notice && !notice.stays ? messageMs(notice.text) : null,
    () => setNotice(null),
  );
  useAutoClear(failed || null, 3_000, () => setFailed(false));
  const input = useRef<HTMLInputElement>(null);
  /** The title after the last spoken fix, for "submit" in the same breath. */
  const spokenTitle = useRef<string | null>(null);
  const submitting = useRef(false);
  const next = value.trim();
  const tooLong = next.length > TITLE_MAX;

  // Ready to type over the old title.
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const speech = useSpeechInput({
    screen: 'rename',
    onPartial: setHeard,
    onFinal: (text) => {
      if (!submitting.current) {
        applySpeech(text);
      }
    },
    onCommand: (command) => {
      if (command === 'submit' && spokenTitle.current) {
        void save(spokenTitle.current);
      }
    },
  });

  function applySpeech(text: string) {
    const edit = editTitleBySpeech(value, text);
    if (edit.kind === 'not-found') {
      spokenTitle.current = null;
      setNotice({
        text: `Could not find "${edit.target}" in the title.`,
        action: 'Use what I said as the title',
        title: polishTitle(text),
        stays: true,
      });
      return;
    }
    spokenTitle.current = edit.title;
    setValue(edit.title);
    setNotice(
      edit.title === value
        ? {text: 'That is already the title.'}
        : {
            text:
              edit.kind === 'edited'
                ? 'Title changed. Save to keep it.'
                : 'Whole title replaced. Save to keep it.',
            action: 'Undo',
            title: value,
          },
    );
    input.current?.focus();
  }

  async function save(newTitle: string) {
    if (!newTitle || pending || newTitle.length > TITLE_MAX) {
      return;
    }
    if (newTitle === title) {
      onClose();
      return;
    }
    submitting.current = true;
    setPending(true);
    setFailed(false);
    try {
      await renameTaskAction(taskId, newTitle);
      onClose();
    } catch {
      submitting.current = false;
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        speech.stop({discard: true});
        void save(next);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pending) {
          onClose();
        }
      }}
      className="space-y-2"
    >
      <div className="flex items-end gap-2">
        <label className="block min-w-0 flex-1 space-y-1 text-xs text-[var(--muted)]">
          Title
          <Input
            ref={input}
            required
            value={value}
            aria-invalid={tooLong}
            readOnly={pending || speech.listening}
            onChange={(event) => {
              setValue(event.target.value);
              setNotice(null);
            }}
          />
        </label>
        <button
          type="button"
          aria-label={speech.listening ? 'Stop listening' : 'Edit the title by voice'}
          disabled={pending}
          onClick={() => {
            setNotice(null);
            spokenTitle.current = null;
            speech.toggle();
          }}
          className={cn(
            'flex h-10 w-10 shrink-0 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full transition-[background-color,transform] duration-200 active:scale-95',
            speech.listening
              ? 'bg-[var(--mint)] text-[var(--on-mint)]'
              : 'bg-[var(--surface-muted)] text-[var(--ink)]',
          )}
        >
          <Mic className="h-4 w-4" />
        </button>
      </div>
      {tooLong ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          Titles can have {TITLE_MAX} characters. Remove{' '}
          {next.length - TITLE_MAX} to save this one.
        </p>
      ) : null}
      {speech.listening ? (
        <p role="status" className="text-xs text-[var(--muted)]">
          {heard
            ? `Heard: ${heard}`
            : 'Listening. Say a fix, like "change Monday to Friday", or a whole new title.'}
        </p>
      ) : null}
      {notice ? (
        <div
          {...noticeHold}
          className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink)]"
        >
          <p role="status">{notice.text}</p>
          {notice.action ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setValue(notice.title ?? value);
                setNotice(null);
                input.current?.focus();
              }}
            >
              {notice.action}
            </Button>
          ) : null}
        </div>
      ) : null}
      {speech.error ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {speech.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="sm"
          variant="accent"
          disabled={pending || !next || tooLong}
        >
          {pending ? 'Saving' : 'Save title'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          The new title was not saved. Check your connection and try again.
        </p>
      ) : null}
    </form>
  );
}
