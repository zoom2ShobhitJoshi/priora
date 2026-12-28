import * as React from 'react';
import {cn} from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({className, type, ...props}, ref) => (
  <input
    type={type}
    className={cn(
      'flex h-10 w-full pointer-coarse:h-11 rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]',
      className,
    )}
    ref={ref}
    {...props}
  />
));
Input.displayName = 'Input';
