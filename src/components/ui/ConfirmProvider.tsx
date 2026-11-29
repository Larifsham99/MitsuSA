import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { TextField } from './Field';

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  /** If set, user must type this exact text to enable confirm (for destructive actions). */
  requireText?: string;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [typed, setTyped] = useState('');
  const resolver = useRef<(v: boolean) => void>(undefined);

  const confirm = useCallback<ConfirmFn>((o) => {
    setTyped('');
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((result: boolean) => {
    resolver.current?.(result);
    resolver.current = undefined;
    setOpts(null);
  }, []);

  const blocked = !!opts?.requireText && typed !== opts.requireText;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={!!opts}
        onClose={() => close(false)}
        title={opts?.title}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>{opts?.cancelLabel ?? 'Batal'}</Button>
            <Button variant={opts?.tone === 'danger' ? 'primary' : 'navy'} disabled={blocked} onClick={() => close(true)} data-testid="confirm-ok">
              {opts?.confirmLabel ?? 'Teruskan'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <div>{opts?.message}</div>
          {opts?.requireText && (
            <TextField label={<>Taip <b>{opts.requireText}</b> untuk sahkan</>} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          )}
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
