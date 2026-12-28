'use client';

import {useEffect, useRef, useState} from 'react';
import {X} from 'lucide-react';
import {TaskAgentChat} from '@/components/task-agent-chat';

function PrioraMark() {
  return (
    <span
      aria-hidden
      className="flex h-11 w-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-[var(--mint)] text-[var(--on-mint)]"
    >
      <span className="text-xl leading-none font-semibold">
        P
      </span>
      <span className="flex flex-col items-end gap-0.5">
        <span className="h-1 w-3 rounded-full bg-[var(--priority-high)]" />
        <span className="h-1 w-2.5 rounded-full bg-[var(--on-mint)]" />
        <span className="h-1 w-1.5 rounded-full bg-[var(--on-mint)]/60" />
      </span>
    </span>
  );
}

export function AgentDock() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 md:bottom-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-end"
    >
      {open ? (
        <section
          aria-label="Agent"
          className="grow-from-button mb-3 flex h-[min(34rem,calc(100dvh-14rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-[var(--surface)] shadow-[0_18px_50px_var(--shade),0_0_0_1px_var(--line)]"
        >
          <header className="flex items-center justify-between px-4 pt-4 pb-1">
            <div className="flex items-center gap-2">
              <PrioraMark />
              <div>
                <h2 className="text-lg leading-none text-[var(--ink)]">
                  Ask Priora
                </h2>
                <p className="mt-1 text-xs leading-none text-[var(--muted)]">
                  Talk a task onto the board
                </p>
              </div>
            </div>
            <button
              type="button"
              className="min-h-9 rounded-md px-3 whitespace-nowrap pointer-coarse:min-h-11 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--pale)]"
              onClick={() => setOpen(false)}
            >
              Close
            </button>
          </header>
          <div className="min-h-0 flex-1 p-3">
            <TaskAgentChat />
          </div>
        </section>
      ) : null}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Close agent' : 'Ask Priora'}
        className={`flex items-center bg-[var(--hero)] text-white shadow-[0_10px_34px_var(--shade),0_0_0_1px_var(--hero-line)] transition-transform duration-200 active:scale-95 ${
          open
            ? 'h-14 w-14 justify-center rounded-2xl'
            : 'gap-2.5 rounded-2xl p-1.5 sm:pr-4'
        }`}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <>
            <PrioraMark />
            <span className="hidden text-left sm:block">
              <span className="block text-sm leading-none font-bold">
                Ask
              </span>
              <span className="mt-1 block text-xs leading-none text-[var(--hero-muted)]">
                your board
              </span>
            </span>
          </>
        )}
      </button>
    </div>
  );
}
