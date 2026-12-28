import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'highlight' | 'secondary' | 'danger' | 'leaf' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-peacock text-peacock-on border-border-strong shadow-paper-sm hover:bg-peacock-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs',
  highlight:
    'bg-marigold text-marigold-on border-border-strong shadow-paper-sm hover:bg-marigold-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs',
  secondary:
    'bg-surface text-ink border-border-strong shadow-paper-sm hover:bg-surface-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs',
  danger:
    'bg-brick text-brick-on border-border-strong shadow-paper-sm hover:bg-brick-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs',
  leaf:
    'bg-leaf text-leaf-on border-border-strong shadow-paper-sm hover:bg-leaf-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs',
  ghost:
    'bg-transparent text-ink border-transparent shadow-none hover:bg-surface-sunk hover:border-border-subtle',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2.5',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled,
    leftIcon,
    rightIcon,
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[4px] border-[1.5px] font-semibold tracking-tight transition-[background-color,transform,box-shadow] duration-150 ease-out',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-x-0 disabled:active:translate-y-0',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
});
