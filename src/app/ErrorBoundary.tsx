import { AlertTriangle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State { error: Error | null }

/** Last line of defence: never show a blank screen. Data is safe in IndexedDB; a reload usually recovers. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MitsuSA error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center" role="alert">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><AlertTriangle className="size-7" /></div>
        <h1 className="text-lg font-bold text-navy-900">Maaf, berlaku ralat</h1>
        <p className="mt-1 max-w-sm text-sm text-slate-500">Data anda selamat dalam peranti ini. Cuba muat semula aplikasi.</p>
        <p className="mt-2 max-w-sm font-mono text-xs break-words text-slate-400">{this.state.error.message}</p>
        <div className="mt-5 flex gap-2">
          <button type="button" className="h-11 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white" onClick={() => window.location.reload()}>Muat semula</button>
          <button type="button" className="h-11 rounded-xl px-4 text-sm font-semibold text-navy-800 ring-1 ring-slate-300" onClick={() => { this.setState({ error: null }); window.location.hash = '#/'; }}>Ke Utama</button>
        </div>
      </div>
    );
  }
}
