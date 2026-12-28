'use client';

import {
  PRIORITY_COLOR,
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
  TASK_PRIORITY,
  type TaskPriority,
} from '@/lib/priority';

type PriorityPickerProps = {
  /** Form field name. Used on the create form. */
  name?: string;
  value?: string;
  onSelect?: (priority: TaskPriority) => void;
};

export function PriorityPicker({
  name,
  value = TASK_PRIORITY.MEDIUM,
  onSelect,
}: PriorityPickerProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs text-[var(--muted)]">Priority</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {PRIORITY_OPTIONS.map((option) => {
          const selected = value === option;
          const swatch = (
            <span
              aria-hidden
              className="h-1.5 w-4 rounded-full"
              style={{background: PRIORITY_COLOR[option]}}
            />
          );
          const label = (
            <span className="inline-flex items-center gap-1.5">
              {swatch}
              {PRIORITY_LABELS[option]}
            </span>
          );

          if (name) {
            return (
              <label key={option} className="cursor-pointer">
                <input
                  type="radio"
                  name={name}
                  value={option}
                  checked={onSelect ? value === option : undefined}
                  defaultChecked={
                    onSelect ? undefined : option === TASK_PRIORITY.MEDIUM
                  }
                  onChange={() => onSelect?.(option)}
                  className="peer sr-only"
                />
                <span className="inline-flex h-8 items-center rounded-md border border-[var(--edge)] px-3 whitespace-nowrap pointer-coarse:h-11 text-xs text-[var(--ink)] peer-checked:border-[var(--button)] peer-checked:bg-[var(--button)] peer-checked:text-[var(--on-button)]">
                  {label}
                </span>
              </label>
            );
          }

          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect?.(option)}
              className={`inline-flex h-8 items-center rounded-md border px-3 whitespace-nowrap pointer-coarse:h-11 text-xs font-semibold ${
                selected
                  ? 'border-[var(--button)] bg-[var(--button)] text-[var(--on-button)]'
                  : 'border-[var(--edge)] text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
