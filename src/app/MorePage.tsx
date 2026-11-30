import { BarChart3, Building2, GraduationCap, Car, ChevronRight, FileCheck2, FileText, Settings, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '@/components/ui';
import { CREDIT } from '@/core/brand';

const ITEMS: { to: string; label: string; desc: string; icon: LucideIcon }[] = [
  { to: '/guide', label: 'Panduan', desc: 'Tutorial langkah demi langkah', icon: GraduationCap },
  { to: '/applications', label: 'Loan Tracker', desc: 'Status permohonan & dokumen', icon: FileCheck2 },
  { to: '/analytics', label: 'Analitik', desc: 'Jualan, sumber lead, kelulusan bank', icon: BarChart3 },
  { to: '/commissions', label: 'Komisen', desc: 'Komisen per unit & status bayaran', icon: Wallet },
  { to: '/vehicles', label: 'Katalog kenderaan', desc: 'Model, varian & harga OTR', icon: Car },
  { to: '/templates', label: 'Template WhatsApp', desc: 'Mesej pantas dengan maklumat automatik', icon: FileText },
  { to: '/banks', label: 'Bank & kadar', desc: 'Kadar faedah untuk banding bank', icon: Building2 },
  { to: '/settings', label: 'Tetapan', desc: 'Profil, keselamatan, storan', icon: Settings },
];

export function MorePage() {
  return (
    <div>
      <PageHeader title="Lagi" />
      <Card className="divide-y divide-slate-100 overflow-hidden">
        {ITEMS.map(({ to, label, desc, icon: Icon }) => (
          <Link key={to} to={to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
            <div className="flex size-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700"><Icon className="size-5" /></div>
            <div className="flex-1"><p className="font-semibold text-navy-900">{label}</p><p className="text-sm text-slate-500">{desc}</p></div>
            <ChevronRight className="size-5 text-slate-300" />
          </Link>
        ))}
      </Card>
      <p className="py-6 text-center text-xs text-slate-400" data-testid="credit">MitsuSA v{__APP_VERSION__} · {CREDIT}</p>
    </div>
  );
}
