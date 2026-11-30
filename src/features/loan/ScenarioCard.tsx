import { Calculator, ExternalLink, FileDown, Trash2 } from 'lucide-react';
import { formatDate } from '@/core/format';
import { formatPct } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Card, CardHeader, EmptyState, LinkButton, useConfirm, useToast } from '@/components/ui';
import { useBanks, useScenarios } from '@/features/banks/hooks';
import { scenarioRepo } from './scenarioRepo';
import { useQuotation } from '@/features/quotations/useQuotation';
import { useCustomer } from '@/features/customers/hooks';
import { useCatalog } from '@/features/vehicles/hooks';

export function ScenarioCard({ customerId }: { customerId: string }) {
  const scenarios = useScenarios(customerId);
  const banks = useBanks();
  const confirm = useConfirm();
  const toast = useToast();
  const quotation = useQuotation();
  const { data: customer } = useCustomer(customerId);
  const catalog = useCatalog();
  return (
    <Card>
      <CardHeader title="Senario loan" subtitle="Snapshot pengiraan yang disimpan"
        action={<LinkButton to={`/loan?customer=${customerId}`} size="sm" variant="secondary" icon={<Calculator className="size-4" />}>Kira loan</LinkButton>} />
      {!scenarios || scenarios.length === 0 ? (
        <EmptyState icon={Calculator} title="Tiada senario" description="Kira ansuran dan simpan untuk rujukan pelanggan." className="py-6" />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="scenario-list">
          {scenarios.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-navy-900">{s.label}</p>
                <p className="text-xs text-slate-500">
                  <b className="text-brand-700">{formatRM(s.result.monthlySen)}/bln</b> · {s.input.tenureMonths / 12} thn · {formatPct(s.input.ratePct)} {s.input.rateType === 'flat' ? 'flat' : 'reducing'} · EIR {formatPct(s.result.eirPct)}
                </p>
                <p className="text-xs text-slate-400">
                  Pinjaman {formatRM(s.result.loanSen, { decimals: false })}{s.bankId && banks?.bankById.get(s.bankId) ? ` · ${banks.bankById.get(s.bankId)!.name}` : ''} · {formatDate(s.createdAt, 'short')}
                </p>
              </div>
              <button type="button" aria-label="Sebut harga PDF" disabled={quotation.busy} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                onClick={() => quotation.run({
                  customer: customer ? { id: customer.id, name: customer.salutation ? `${customer.salutation} ${customer.name}` : customer.name, phone: customer.phone } : undefined,
                  vehicle: { model: s.modelId ? catalog?.modelById.get(s.modelId)?.name : undefined, variant: s.variantId ? catalog?.variantById.get(s.variantId)?.name : undefined },
                  loan: { input: s.input, result: s.result },
                  bankName: s.bankId ? banks?.bankById.get(s.bankId)?.name : undefined,
                })}>
                <FileDown className="size-4" />
              </button>
              <LinkButton to={`/loan?scenario=${s.id}`} variant="ghost" size="icon" aria-label="Buka dalam kalkulator"><ExternalLink className="size-4" /></LinkButton>
              <button type="button" aria-label="Padam senario" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                onClick={async () => {
                  if (!(await confirm({ title: 'Padam senario?', message: s.label, confirmLabel: 'Padam', tone: 'danger' }))) return;
                  try { await scenarioRepo.remove(s.id); toast.success('Senario dipadam'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Gagal'); }
                }}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
