import { CalendarRange, FileDown, MessageCircle, Save } from 'lucide-react';
import { formatPct, type LoanInput, type LoanResult } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Button, Card } from '@/components/ui';

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className={strong ? 'font-bold text-navy-900' : 'font-medium text-charcoal-900'}>{value}</span>
    </div>
  );
}

export function ResultPanel({ input, result, incomeSen, onSchedule, onSave, onWhatsApp, onPdf, pdfBusy }: { input: LoanInput; result: LoanResult; incomeSen?: number; onSchedule: () => void; onSave: () => void; onWhatsApp: () => void; onPdf: () => void; pdfBusy?: boolean }) {
  const ratio = incomeSen ? (result.monthlySen / incomeSen) * 100 : undefined;
  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-navy-900 to-navy-700 p-5 text-white">
        <p className="text-xs font-medium tracking-wide text-white/70 uppercase">Ansuran bulanan</p>
        <p className="mt-1 text-3xl font-bold tracking-tight" data-testid="monthly">{formatRM(result.monthlySen)}</p>
        <p className="mt-1 text-xs text-white/70">
          {input.tenureMonths} bulan · {formatPct(input.ratePct)} {input.rateType === 'flat' ? 'flat' : 'reducing'}
          {result.lastMonthlySen !== result.monthlySen && ` · bayaran akhir ${formatRM(result.lastMonthlySen)}`}
        </p>
      </div>
      <div className="divide-y divide-slate-100 px-4">
        <Row label="Harga selepas diskaun" value={formatRM(input.priceSen - input.discountSen)} />
        <Row label="Deposit" value={formatRM(input.downpaymentSen)} />
        <Row label="Jumlah pinjaman" value={formatRM(result.loanSen)} strong />
        <Row label="Margin pembiayaan" value={formatPct(result.marginPct, 1)} />
        <Row label="Jumlah faedah" value={formatRM(result.totalInterestSen)} />
        <Row label="Jumlah bayaran balik" value={formatRM(result.totalPayableSen)} />
        <Row label="EIR (kadar efektif, reducing)" value={formatPct(result.eirPct)} strong />
        {input.rateType === 'reducing' && <Row label="Setara kadar flat" value={formatPct(result.flatEquivalentPct)} />}
        {ratio !== undefined && <Row label="Ansuran ÷ pendapatan pelanggan" value={formatPct(ratio, 1)} />}
      </div>
      {ratio !== undefined && <p className="px-4 pb-1 text-[11px] text-slate-500">Anggaran sahaja – bukan DSR penuh (tidak termasuk komitmen lain).</p>}
      <div className="grid grid-cols-2 gap-2 p-4">
        <Button variant="secondary" icon={<CalendarRange className="size-4" />} onClick={onSchedule}>Jadual bayaran</Button>
        <Button icon={<Save className="size-4" />} onClick={onSave}>Simpan senario</Button>
        <Button variant="secondary" icon={<MessageCircle className="size-4 text-emerald-600" />} onClick={onWhatsApp}>WhatsApp</Button>
        <Button variant="navy" icon={<FileDown className="size-4" />} loading={pdfBusy} onClick={onPdf}>Sebut harga PDF</Button>
      </div>
    </Card>
  );
}
