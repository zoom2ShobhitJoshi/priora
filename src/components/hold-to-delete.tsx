'use client';

import {useEffect, useRef, useState} from 'react';
import {deleteTaskAction} from '@/app/actions/tasks';
import {cn} from '@/lib/utils';

const HOLD_MS = 1_100;
const CONFIRM_MS = 5_000;

const DELETE_FAILED = 'Not deleted. Check your connection and try again.';

type Phase = 'idle' | 'holding' | 'deleting';

/**
 * Deletes a task for good after a full press. Letting go early drains the
 * fill and nothing happens. Place it in a wrapping flex row: the hint takes its
 * own line, so the button never moves under the pointer.
 */
export function HoldToDelete({taskId, title}: {taskId: string; title: string}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const failed = message === DELETE_FAILED;
  const timer = useRef<number | null>(null);
  const armedUntil = useRef(0);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
    },
    [],
  );

  async function remove() {
    timer.current = null;
    armedUntil.current = 0;
    setPhase('deleting');
    setMessage('');
    try {
      await deleteTaskAction(taskId);
    } catch {
      setPhase('idle');
      setMessage(DELETE_FAILED);
    }
  }

  function begin() {
    if (phase !== 'idle' || timer.current !== null) {
      return;
    }
    setMessage('');
    setPhase('holding');
    timer.current = window.setTimeout(() => void remove(), HOLD_MS);
  }

  function cancel() {
    if (timer.current === null) {
      return;
    }
    window.clearTimeout(timer.current);
    timer.current = null;
    setPhase('idle');
    setMessage('Keep holding to delete.');
  }

  /** Screen readers click without a press to hold, so they confirm twice. */
  function onAssistiveClick() {
    if (phase !== 'idle') {
      return;
    }
    if (Date.now() < armedUntil.current) {
      void remove();
      return;
    }
    armedUntil.current = Date.now() + CONFIRM_MS;
    setMessage('Activate again to delete permanently.');
  }

  const label = phase === 'deleting' ? 'Deleting' : 'Hold to delete';
  const filled = phase !== 'idle';

  return (
    <>
      <button
        type="button"
        aria-label={`${label}: ${title}`}
        disabled={phase === 'deleting'}
        onPointerDown={(event) => {
          if (event.button === 0) {
            begin();
          }
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onBlur={() => {
          cancel();
          armedUntil.current = 0;
        }}
        onKeyDown={(event) => {
          if (event.key !== ' ' && event.key !== 'Enter') {
            return;
          }
          event.preventDefault();
          if (!event.repeat) {
            begin();
          }
        }}
        onKeyUp={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            cancel();
          }
        }}
        onClick={(event) => {
          if (event.detail === 0) {
            onAssistiveClick();
          }
        }}
        onContextMenu={(event) => event.preventDefault()}
        className={cn(
          'relative inline-flex h-8 touch-manipulation items-center overflow-hidden rounded-md px-3 text-xs font-semibold whitespace-nowrap pointer-coarse:h-11 text-[var(--danger)] shadow-[inset_0_0_0_1px_var(--danger)] select-none [-webkit-touch-callout:none]',
          'transition-transform duration-200',
          phase === 'holding' && 'scale-[.98]',
        )}
      >
        <span>{label}</span>
        <span
          aria-hidden
          data-hold-fill
          className="absolute inset-0 grid place-items-center bg-[var(--danger)] text-[var(--on-danger)]"
          style={{
            clipPath: filled ? 'inset(0)' : 'inset(0 100% 0 0)',
            transition:
              phase === 'holding'
                ? `clip-path ${HOLD_MS}ms linear`
                : 'clip-path 250ms ease-out',
          }}
        >
          {label}
        </span>
      </button>
      <span
        role="status"
        className={cn(
          'basis-full text-xs empty:absolute',
          failed ? 'text-[var(--danger)]' : 'text-[var(--muted)]',
        )}
      >
        {message}
      </span>
    </>
  );
}
