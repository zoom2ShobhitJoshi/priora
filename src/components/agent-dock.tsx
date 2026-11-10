'use client';

import {useEffect, useRef, useState} from 'react';
import {X} from 'lucide-react';
import {TaskAgentChat} from '@/components/task-agent-chat';

function PrioraMark() {
  return (
    <span
      aria-hidden
      className="flex h-11 w-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-[var(--surface)] text-[var(--ink)]"
    >
      <span className="font-[family-name:var(--font-display)] text-xl leading-none font-semibold">
        P
      </span>
      <span className="flex flex-col items-end gap-0.5">
        <span className="h-1 w-3 rounded-full bg-[var(--accent)]" />
        <span className="h-1 w-2.5 rounded-full bg-[var(--ink)]" />
        <span className="h-1 w-1.5 rounded-full bg-[var(--muted)]" />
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
      className="fixed bottom-4 right-4 z-40 flex flex-col items-end"
    >
      {open ? (
        <section
          aria-label="Agent"
          className="mb-3 flex h-[min(32rem,calc(100vh-6rem))] w-[min(24rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-xl"
        >
          <header className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2">
            <div className="flex items-center gap-2">
              <PrioraMark />
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg leading-none text-[var(--ink)]">
                  Ask Priora
                </h2>
                <p className="mt-1 text-[11px] leading-none text-[var(--muted)]">
                  Talk a task onto the board
                </p>
              </div>
            </div>
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs text-[var(--muted)] hover:bg-[var(--surface-muted)]"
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
        className={`flex items-center bg-[var(--ink)] text-[var(--surface)] shadow-[0_12px_28px_rgba(11,61,74,0.28)] ring-1 ring-white/15 transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] ${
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
              <span className="block font-[family-name:var(--font-display)] text-sm leading-none tracking-tight">
                Ask
              </span>
              <span className="mt-1 block text-[10px] leading-none tracking-wide text-[var(--surface)]/70">
                your board
              </span>
            </span>
          </>
        )}
      </button>
    </div>
  );
}
