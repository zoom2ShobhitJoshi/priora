import * as React from 'react';
import {ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';

/** Draws its own arrow, because browsers push theirs against the edge. */
export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({className, ...props}, ref) => (
  <span className="relative block">
    <select
      className={cn(
        'block h-11 w-full appearance-none rounded-lg border border-[var(--edge)] bg-[var(--surface)] pr-9 pl-3 text-sm text-ellipsis text-[var(--ink)]',
        className,
      )}
      ref={ref}
      {...props}
    />
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
    />
  </span>
));
Select.displayName = 'Select';
