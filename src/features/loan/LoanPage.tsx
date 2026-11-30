import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { calculateLoan, type LoanOptions } from '@/core/finance/loan';
import { Card, LinkButton, PageHeader, cn } from '@/components/ui';
import { formatRM } from '@/core/money';
import { useBanks, useScenario } from '@/features/banks/hooks';
import { useCustomer } from '@/features/customers/hooks';
import { useSettings, useSettingsLoaded } from '@/features/settings/useSettings';
import { useCatalog } from '@/features/vehicles/hooks';
import { currentPrice } from '@/features/vehicles/vehicleRepo';
import { CompareTab } from './CompareTab';
import { LoanInputs } from './LoanInputs';
import { ResultPanel } from './ResultPanel';
import { ReverseTab } from './ReverseTab';
import { SaveScenarioDialog } from './SaveScenarioDialog';
import { ScheduleDialog } from './ScheduleDialog';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';
import { useQuotation } from '@/features/quotations/useQuotation';
import { formFromScenario, initialLoanForm, toLoanInput, type LoanFormState } from './loanForm';

type Tab = 'calc' | 'reverse' | 'compare';
const TABS: { value: Tab; label: string }[] = [
  { value: 'calc', label: 'Kalkulator' },
  { value: 'reverse', label: 'Bajet' },
  { value: 'compare', label: 'Banding Bank' },
];

export function LoanPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'calc') as Tab;
  const customerParam = params.get('customer') ?? '';
  const scenarioParam = params.get('scenario');

  const settings = useSettings();
  const settingsLoaded = useSettingsLoaded();
  const catalog = useCatalog();
  const banks = useBanks();
  const scenario = useScenario(scenarioParam);
  const { data: customer } = useCustomer(customerParam || scenario?.customerId || undefined);
  const opts = useMemo<LoanOptions>(() => ({ rounding: settings.finance.rounding }), [settings.finance.rounding]);

  const defaults = useMemo(
    () => ({ region: settings.defaultRegion, rateType: settings.finance.defaultRateType, tenureMonths: settings.finance.defaultTenureMonths, dpPct: settings.finance.defaultDownpaymentPct }),
    [settings],
  );
  const [s, setS] = useState<LoanFormState>(() => ({ ...initialLoanForm(defaults), customerId: customerParam }));
  const [seeded, setSeeded] = useState<string>('');
  const update = (patch: Partial<LoanFormState>) => setS((cur) => ({ ...cur, ...patch }));

  // Seed from settings (once loaded), a saved scenario, or the linked customer's vehicle interest.
  useEffect(() => {
    const key = `${scenarioParam ?? ''}|${customerParam}`;
    if (seeded === key || !settingsLoaded) return;
    if (scenarioParam && scenario === undefined) return; // loading
    if (customerParam && customer === undefined) return;
    if (!catalog) return;
    let next: LoanFormState = { ...initialLoanForm(defaults), customerId: customerParam };
    if (scenario) next = formFromScenario(next, scenario);
    else if (customer?.interestedModelId) {
      next.modelId = customer.interestedModelId;
      if (customer.interestedVariantId) {
        next.variantId = customer.interestedVariantId;
        const p = currentPrice(catalog.pricesByVariant.get(customer.interestedVariantId) ?? [], next.region);
        if (p) next.priceSen = p.otrPriceSen;
      }
    }
    setS(next);
    setSeeded(key);
  }, [scenarioParam, scenario, customerParam, customer, catalog, defaults, seeded, settingsLoaded]);

  const { input, errors } = toLoanInput(s);
  const result = useMemo(() => (input ? calculateLoan(input, opts) : undefined), [input && JSON.stringify(input), opts]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showErrors, setShowErrors] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const quotation = useQuotation();

  const setTab = (t: Tab) => {
    const p = new URLSearchParams(params);
    if (t === 'calc') p.delete('tab'); else p.set('tab', t);
    setParams(p, { replace: true });
  };

  const model = s.modelId ? catalog?.modelById.get(s.modelId) : undefined;
  const variant = s.variantId ? catalog?.variantById.get(s.variantId) : undefined;
  const bankRate = s.bankRateId ? banks?.rates.find((r) => r.id === s.bankRateId) : undefined;
  const bankName = bankRate ? banks?.bankById.get(bankRate.bankId)?.name : undefined;
  const waLoan = useMemo(
    () => (input && result ? { input, result, modelId: s.modelId || undefined, variantId: s.variantId || undefined, bankName } : undefined),
    [input && JSON.stringify(input), result, s.modelId, s.variantId, bankName], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const label = [model?.name, variant?.name, `${s.tenureMonths / 12} thn`, bankRate && banks?.bankById.get(bankRate.bankId)?.name].filter(Boolean).join(' · ');

  return (
    <div className="space-y-4">
      <PageHeader title="Kalkulator Loan" subtitle={customer ? `Untuk ${customer.name}` : 'Flat (HP), reducing balance & EIR'} back={customer ? `/customers/${customer.id}` : undefined}
        actions={<LinkButton to="/applications" size="sm" variant="secondary">Tracker</LinkButton>} />

      <div role="tablist" aria-label="Mod kalkulator" className="grid grid-cols-3 rounded-2xl bg-white p-1 shadow-card ring-1 ring-slate-200/70">
        {TABS.map((t) => (
          <button key={t.value} role="tab" type="button" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
            className={cn('rounded-xl py-2 text-sm font-semibold transition-colors', tab === t.value ? 'bg-navy-900 text-white' : 'text-slate-500 hover:text-navy-900')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'calc' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div onBlur={() => setShowErrors(true)}>
            <LoanInputs state={s} update={update} catalog={catalog} errors={showErrors ? errors : {}} />
          </div>
          {input && result && (
            <button
              type="button"
              onClick={() => document.getElementById('loan-result')?.scrollIntoView({ behavior: 'smooth' })}
              className="fixed inset-x-4 bottom-20 z-20 flex items-center justify-between rounded-2xl bg-navy-900 px-4 py-3 text-white shadow-raised lg:hidden"
              data-testid="sticky-monthly"
            >
              <span className="text-xs text-white/70">Ansuran bulanan</span>
              <span className="text-lg font-bold">{formatRM(result.monthlySen)}</span>
            </button>
          )}
          <div id="loan-result" className="scroll-mt-20 lg:sticky lg:top-6 lg:self-start">
            {input && result ? (
              <ResultPanel input={input} result={result} incomeSen={customer?.monthlyIncomeSen} onSchedule={() => setScheduleOpen(true)} onSave={() => setSaveOpen(true)} onWhatsApp={() => setWaOpen(true)} pdfBusy={quotation.busy}
                onPdf={() => quotation.run({ customer: customer ? { id: customer.id, name: customer.salutation ? `${customer.salutation} ${customer.name}` : customer.name, phone: customer.phone } : undefined, vehicle: { model: model?.name, variant: variant?.name }, loan: { input, result }, bankName })} />
            ) : (
              <Card className="p-6 text-center text-sm text-slate-500">Lengkapkan harga, deposit dan kadar untuk melihat ansuran.</Card>
            )}
          </div>
        </div>
      )}
      {tab === 'reverse' && <ReverseTab state={s} update={update} opts={opts} onUse={() => setTab('calc')} />}
      {tab === 'compare' && <CompareTab state={s} update={update} catalog={catalog} opts={opts} onUse={() => setTab('calc')} />}

      {input && (
        <>
          <ScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} input={input} opts={opts} />
          <SaveScenarioDialog open={saveOpen} onClose={() => setSaveOpen(false)} input={input} opts={opts}
            defaultCustomerId={s.customerId || customer?.id || ''} defaultLabel={label}
            modelId={s.modelId} variantId={s.variantId} bankId={bankRate?.bankId} />
          {waLoan && <WhatsAppComposer open={waOpen} onClose={() => setWaOpen(false)} customer={customer ?? undefined} loan={waLoan} />}
        </>
      )}
    </div>
  );
}
