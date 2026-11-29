import { Loader2 } from 'lucide-react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from './cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'navy' | 'whatsapp';
type Size = 'sm' | 'md' | 'lg' | 'icon';

const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700 shadow-sm',
  navy: 'bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 shadow-sm',
  secondary: 'bg-white text-navy-900 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
  ghost: 'text-navy-800 hover:bg-slate-100',
  danger: 'bg-white text-brand-700 ring-1 ring-inset ring-brand-100 hover:bg-brand-50',
  whatsapp: 'bg-[#1f9d55] text-white hover:bg-[#188a49] active:bg-[#188a49] shadow-sm',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
  icon: 'h-10 w-10 justify-center',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

export function buttonClasses({ variant = 'primary', size = 'md', block, className }: { variant?: Variant; size?: Size; block?: boolean; className?: string } = {}) {
  return cn(
    'inline-flex items-center justify-center rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    variants[variant],
    sizes[size],
    block && 'w-full',
    className,
  );
}

type StyleProps = { variant?: Variant; size?: Size; block?: boolean; icon?: ReactNode };

/** Router link styled as a button (avoids invalid <button> inside <a>). */
export function LinkButton({ variant, size, block, icon, className, children, ...rest }: StyleProps & LinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, block, className })} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

/** External/native link styled as a button (tel:, https://wa.me …). */
export function AnchorButton({ variant, size, block, icon, className, children, ...rest }: StyleProps & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={buttonClasses({ variant, size, block, className })} {...rest}>
      {icon}
      {children}
    </a>
  );
}

export function Button({ variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, block, className })}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}
