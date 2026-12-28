import * as React from 'react';
import {cva, type VariantProps} from 'class-variance-authority';
import {cn} from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--button)] text-[var(--on-button)] hover:opacity-90',
        accent:
          'bg-[var(--mint)] text-[var(--on-mint)] hover:opacity-90',
        outline:
          'bg-transparent shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-[var(--pale)]',
        ghost: 'hover:bg-[var(--pale)]',
        danger: 'bg-[var(--danger)] text-[var(--on-danger)] hover:opacity-90',
      },
      size: {
        default: 'h-10 px-4 py-2 pointer-coarse:h-11',
        sm: 'h-8 rounded-md px-3 text-xs pointer-coarse:h-11',
        lg: 'h-11 px-6',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({className, variant, size, ...props}, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({variant, size, className}))}
      {...props}
    />
  ),
);
Button.displayName = 'Button';
