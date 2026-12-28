'use client';

import {useSyncExternalStore} from 'react';
import {Moon, Sun} from 'lucide-react';
import {THEME_KEY} from '@/lib/theme';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-mode'],
  });
  return () => observer.disconnect();
}

function isDark() {
  return document.documentElement.dataset.mode === 'dark';
}

function toggle() {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.mode = next;
  try {
    window.localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private browsing can refuse storage. The mode still applies to this page.
  }
}

/** The knob shrinks a little while pressed, then slides across. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={toggle}
      className="group flex h-11 w-17 shrink-0 items-center rounded-full"
    >
      <span className="relative block h-[34px] w-full rounded-full bg-[var(--surface-muted)] shadow-[inset_0_0_0_1px_var(--line)]">
        <span className="absolute top-1 left-1 grid h-[26px] w-[26px] place-items-center rounded-full bg-white text-[var(--on-mint)] transition-[translate,scale,background-color] duration-300 ease-[var(--ease-glide)] group-active:scale-85 dark:translate-x-[34px] dark:bg-[var(--mint)]">
          <Sun className="h-4 w-4 dark:hidden" />
          <Moon className="hidden h-4 w-4 dark:block" />
        </span>
      </span>
    </button>
  );
}
