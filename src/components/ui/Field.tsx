import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from './cn';

const control =
  'block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-[15px] text-charcoal-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-navy-500 focus:outline-none disabled:bg-slate-50 aria-[invalid=true]:ring-brand-500';

interface FieldWrapProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  id: string;
  children: ReactNode;
}

function FieldWrap({ label, error, hint, required, id, children }: FieldWrapProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-brand-600" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="text-xs font-medium text-brand-700" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

type Common = { label: ReactNode; error?: string; hint?: ReactNode };

export const TextField = forwardRef<HTMLInputElement, Common & InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { label, error, hint, className, id, required, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} required={required} id={fid}>
      <input ref={ref} id={fid} required={required} aria-invalid={!!error} aria-describedby={error ? `${fid}-err` : undefined} className={cn(control, className)} {...rest} />
    </FieldWrap>
  );
});

export function TextAreaField({ label, error, hint, className, id, required, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} required={required} id={fid}>
      <textarea id={fid} required={required} aria-invalid={!!error} rows={3} className={cn(control, 'resize-y', className)} {...rest} />
    </FieldWrap>
  );
}

export function SelectField({ label, error, hint, className, id, required, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} required={required} id={fid}>
      <select id={fid} required={required} aria-invalid={!!error} className={cn(control, 'appearance-auto pr-8', className)} {...rest}>
        {children}
      </select>
    </FieldWrap>
  );
}
