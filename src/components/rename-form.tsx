'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {renameTaskAction} from '@/app/actions/tasks';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

type RenameFormProps = {
  taskId: string;
  title: string;
  onClose: () => void;
};

export function RenameForm({taskId, title, onClose}: RenameFormProps) {
  const [value, setValue] = useState(title);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const next = value.trim();

  // Ready to type over the old title.
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!next || pending) {
      return;
    }
    if (next === title) {
      onClose();
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      await renameTaskAction(taskId, next);
      onClose();
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pending) {
          onClose();
        }
      }}
      className="space-y-2"
    >
      <label className="block space-y-1 text-xs text-[var(--muted)]">
        Title
        <Input
          ref={input}
          required
          value={value}
          readOnly={pending}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="sm"
          variant="accent"
          disabled={pending || !next}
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
          The new title was not saved. Try again.
        </p>
      ) : null}
    </form>
  );
}
