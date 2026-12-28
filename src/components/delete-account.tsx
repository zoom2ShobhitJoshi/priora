'use client';

import {useRef, useState} from 'react';
import {deleteAccountAction} from '@/app/actions/account';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

const WORD = 'DELETE';
const FAILED =
  'Your account was not deleted. Check your connection and try again.';

export function DeleteAccount({calendar}: {calendar: boolean}) {
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function remove() {
    if (typed.trim().toUpperCase() !== WORD) {
      setError(`Type ${WORD} in the box to confirm.`);
      field.current?.focus();
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await deleteAccountAction();
      // What this browser remembers, such as the theme and the board's filter.
      window.localStorage.clear();
      // A full load, so nothing of the old board stays in memory.
      window.location.replace(`/login?account=${result}`);
    } catch {
      setError(FAILED);
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl bg-[var(--surface)] p-6 shadow-[0_0_0_1px_var(--line)]">
      <h2 className="text-xl text-[var(--ink)]">Delete account</h2>
      <p className="mt-3 text-sm text-[var(--muted)]">
        Removes your account and everything Priora keeps about you: all tasks,
        notes, history, reminders and notifications
        {calendar ? ', and your Priora calendar in Google Calendar' : ''}. This
        cannot be undone.
      </p>
      {asking ? (
        <form
          className="mt-4 max-w-sm"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void remove();
          }}
        >
          <label className="block space-y-2 text-sm text-[var(--ink)]">
            <span className="block">Type {WORD} to confirm</span>
            <Input
              ref={field}
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              disabled={pending}
              aria-invalid={error !== ''}
              aria-describedby="delete-account-error"
              onChange={(event) => {
                setTyped(event.target.value);
                setError('');
              }}
            />
          </label>
          {/* Its lines are always kept free, so the buttons never move. */}
          <p
            id="delete-account-error"
            role="alert"
            className="mt-2 min-h-10 text-sm text-[var(--danger)]"
          >
            {error}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? 'Deleting' : 'Delete everything'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setAsking(false);
                setTyped('');
                setError('');
              }}
            >
              Keep my account
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="mt-4 text-[var(--danger)]"
          onClick={() => setAsking(true)}
        >
          Delete account
        </Button>
      )}
    </section>
  );
}
