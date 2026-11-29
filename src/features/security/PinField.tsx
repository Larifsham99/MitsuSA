import { forwardRef } from 'react';
import { PIN_LENGTH } from '@/core/security/vault';
import { cn } from '@/components/ui';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

/** Numeric PIN input with dot indicators. Uses a real input so mobile shows the numeric keypad. */
export const PinField = forwardRef<HTMLInputElement, Props>(function PinField({ value, onChange, onComplete, label, disabled, invalid, autoFocus }, ref) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <div className="relative mx-auto w-fit">
        <input
          ref={ref}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="\d*"
          maxLength={PIN_LENGTH}
          aria-label={label}
          aria-invalid={invalid}
          autoFocus={autoFocus}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
            onChange(v);
            if (v.length === PIN_LENGTH) onComplete?.(v);
          }}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
        />
        <div className={cn('flex gap-3', invalid && 'animate-shake')} aria-hidden>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span
              key={i}
              className={cn(
                'flex size-11 items-center justify-center rounded-xl ring-1 ring-inset transition-colors',
                i < value.length ? 'bg-white ring-white' : 'bg-white/5 ring-white/20',
                invalid && 'ring-brand-500',
              )}
            >
              {i < value.length && <span className="size-2.5 rounded-full bg-navy-900" />}
            </span>
          ))}
        </div>
      </div>
    </label>
  );
});
