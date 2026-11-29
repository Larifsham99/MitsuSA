import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { cn } from './cn';

type ToastKind = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  kind: ToastKind;
  message: ReactNode;
  action?: { label: string; onClick: () => void };
  persistent?: boolean;
}

interface ToastApi {
  show: (t: Omit<Toast, 'id'>) => void;
  success: (m: ReactNode) => void;
  error: (m: ReactNode) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++seq;
      setToasts((list) => [...list.slice(-1), { ...t, id }]);
      if (!t.persistent) setTimeout(() => dismiss(id), t.kind === 'error' ? 6000 : 2500);
    },
    [dismiss],
  );
  const api: ToastApi = {
    show,
    success: (message) => show({ kind: 'success', message }),
    error: (message) => show({ kind: 'error', message }),
  };
  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        {toasts.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-navy-900 px-4 py-3 text-sm text-white shadow-raised">
              <Icon className={cn('size-5 shrink-0', t.kind === 'success' && 'text-emerald-400', t.kind === 'error' && 'text-brand-500', t.kind === 'info' && 'text-sky-300')} />
              <div className="flex-1">{t.message}</div>
              {t.action && (
                <button type="button" className="font-semibold text-sky-300" onClick={() => { t.action!.onClick(); dismiss(t.id); }}>
                  {t.action.label}
                </button>
              )}
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Tutup" className="text-white/60 hover:text-white"><X className="size-4" /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
