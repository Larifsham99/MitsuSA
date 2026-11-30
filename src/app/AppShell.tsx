import { BarChart3, Building2, GraduationCap, Calculator, CalendarCheck, Car, FileCheck2, FileText, LayoutDashboard, Wallet, Lock, Menu, Settings, Users, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { templateRepo } from '@/features/whatsapp/templateRepo';
import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LoadingState, cn } from '@/components/ui';
import { useLocation } from 'react-router-dom';
import { ErrorBoundary } from './ErrorBoundary';
import { SyncIndicator } from '@/features/sync/SyncIndicator';
import { Wordmark } from '@/components/Logo';
import { useVault } from '@/features/security/VaultProvider';
import { CREDIT } from '@/core/brand';

interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }

/** Desktop sidebar: everything. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Utama', icon: LayoutDashboard, end: true },
  { to: '/customers', label: 'Pelanggan', icon: Users },
  { to: '/followups', label: 'Follow-up', icon: CalendarCheck },
  { to: '/loan', label: 'Kalkulator loan', icon: Calculator },
  { to: '/applications', label: 'Loan Tracker', icon: FileCheck2 },
  { to: '/commissions', label: 'Komisen', icon: Wallet },
  { to: '/analytics', label: 'Analitik', icon: BarChart3 },
  { to: '/vehicles', label: 'Katalog', icon: Car },
  { to: '/templates', label: 'Template WhatsApp', icon: FileText },
  { to: '/banks', label: 'Bank & kadar', icon: Building2 },
  { to: '/settings', label: 'Tetapan', icon: Settings },
  { to: '/guide', label: 'Panduan', icon: GraduationCap },
];

/** Mobile bottom bar: the daily essentials; the rest lives under "Lagi". */
const MOBILE_ITEMS: NavItem[] = [
  { to: '/', label: 'Utama', icon: LayoutDashboard, end: true },
  { to: '/customers', label: 'Pelanggan', icon: Users },
  { to: '/followups', label: 'Follow-up', icon: CalendarCheck },
  { to: '/loan', label: 'Loan', icon: Calculator },
  { to: '/more', label: 'Lagi', icon: Menu },
];

export function AppShell() {
  const { lock, pinEnabled } = useVault();
  const location = useLocation();
  useEffect(() => {
    templateRepo.ensureDefaults().catch(() => undefined);
  }, []);
  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-navy-900 p-4 text-white lg:flex">
        <div className="px-2 py-3"><Wordmark /></div>
        <nav className="mt-6 flex-1 space-y-1" aria-label="Navigasi utama">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white')}
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('size-5', isActive && 'text-brand-500')} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="px-1 pb-1"><SyncIndicator withLabel /></div>
        <p className="px-3 pt-2 text-[11px] leading-snug text-white/40" data-testid="credit">{CREDIT}</p>
        {pinEnabled && (
          <button type="button" onClick={lock} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white">
            <Lock className="size-5" /> Kunci aplikasi
          </button>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 bg-navy-900 text-white pt-safe lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Wordmark />
            <div className="flex items-center gap-1">
              <SyncIndicator />
              {pinEnabled && (
                <button type="button" onClick={lock} className="rounded-xl p-2 text-white/80 hover:bg-white/10" aria-label="Kunci aplikasi">
                  <Lock className="size-5" />
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 lg:px-8 lg:pt-8 lg:pb-10">
          {/* Keyed by route so navigating away clears a crashed page. */}
          <ErrorBoundary key={location.pathname}>
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur pb-safe lg:hidden" aria-label="Navigasi utama">
          <div className="grid grid-cols-5">
            {MOBILE_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium', isActive ? 'text-brand-600' : 'text-slate-500')}
              >
                <Icon className="size-5" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
