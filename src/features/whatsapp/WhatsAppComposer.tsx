import { AlertTriangle, Copy, MessageCircle, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TEMPLATE_CATEGORIES, type Customer, type FollowUp, type TemplateCategory } from '@/core/db/types';
import { calculateLoan } from '@/core/finance/loan';
import { normalizeMyPhone } from '@/core/validation';
import { AnchorButton, Button, Dialog, LinkButton, SelectField, TextField, useToast } from '@/components/ui';
import { useBanks, useScenarios } from '@/features/banks/hooks';
import { customerRepo } from '@/features/customers/customerRepo';
import { followUpRepo } from '@/features/followups/followUpRepo';
import { useTemplates } from '@/features/followups/hooks';
import { useSettings } from '@/features/settings/useSettings';
import { useCatalog } from '@/features/vehicles/hooks';
import { TEMPLATE_CATEGORY_LABELS } from './labels';
import { buildTemplateValues, renderTemplate, whatsappUrl, type LoanContext } from './template';
import { appBaseUrl, buildFormUrl } from '@/features/customerForm/formLink';

export interface ComposerLoan extends LoanContext {
  modelId?: string;
  variantId?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  customer?: Customer;
  loan?: ComposerLoan;
  followUp?: FollowUp;
  defaultCategory?: TemplateCategory;
  /** Pre-select a template by name (e.g. "Borang maklumat pelanggan"). */
  defaultTemplateName?: string;
}

const BLANK = '__blank__';

export function WhatsAppComposer({ open, onClose, customer, loan, followUp, defaultCategory, defaultTemplateName }: Props) {
  const toast = useToast();
  const settings = useSettings();
  const catalog = useCatalog();
  const banks = useBanks();
  const templates = useTemplates();
  const scenarios = useScenarios(customer?.id);

  const [templateId, setTemplateId] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [text, setText] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [markDone, setMarkDone] = useState(true);

  // Choose sensible defaults when opened.
  useEffect(() => {
    if (!open || !templates) return;
    const cat: TemplateCategory = defaultCategory ?? (loan ? 'quotation' : followUp ? 'follow_up' : 'greeting');
    const byName = defaultTemplateName ? templates.find((t) => t.name.toLowerCase() === defaultTemplateName.toLowerCase()) : undefined;
    setTemplateId(byName?.id ?? templates.find((t) => t.category === cat)?.id ?? templates[0]?.id ?? BLANK);
    setPhoneInput('');
    setMarkDone(true);
    // Only re-pick when the dialog opens or templates change — not on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, templates]);

  const hasLoan = !!loan;
  useEffect(() => {
    if (open && !hasLoan) setScenarioId(scenarios?.[0]?.id ?? '');
  }, [open, hasLoan, scenarios]);

  const scenario = scenarios?.find((s) => s.id === scenarioId);
  const loanCtx: ComposerLoan | undefined = loan ?? (scenario
    ? { input: scenario.input, result: scenario.result, bankName: scenario.bankId ? banks?.bankById.get(scenario.bankId)?.name : undefined, modelId: scenario.modelId, variantId: scenario.variantId }
    : undefined);
  const modelId = loanCtx?.modelId ?? customer?.interestedModelId;
  const variantId = loanCtx?.modelId ? loanCtx.variantId : customer?.interestedVariantId;
  const template = templates?.find((t) => t.id === templateId);
  const saPhone = normalizeMyPhone(settings.profile.phone);
  const formLink = saPhone
    ? buildFormUrl(appBaseUrl(), { saPhone, saName: settings.profile.name, ref: customer?.id, name: customer?.name, models: (catalog?.models ?? []).filter((m) => m.active).map((m) => m.name) })
    : undefined;

  const rendered = useMemo(() => {
    if (!template) return { text: '', missing: [] as string[], unknown: [] as string[] };
    const values = buildTemplateValues({
      customer,
      profile: settings.profile,
      model: modelId ? catalog?.modelById.get(modelId) : undefined,
      variant: variantId ? catalog?.variantById.get(variantId) : undefined,
      loan: loanCtx ? { ...loanCtx, result: loanCtx.result ?? calculateLoan(loanCtx.input) } : undefined,
      nextFollowUp: followUp ?? (customer?.nextFollowUpAt ? { dueAt: customer.nextFollowUpAt } : undefined),
      formLink: formLink,
    });
    return renderTemplate(template.body, values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, customer, settings.profile, modelId, variantId, catalog, JSON.stringify(loanCtx?.input), loanCtx?.bankName, followUp?.dueAt, formLink]);

  useEffect(() => {
    if (open) setText(templateId === BLANK ? '' : rendered.text);
  }, [open, templateId, rendered.text]);

  const phone = customer?.phone ?? (phoneInput.trim() ? normalizeMyPhone(phoneInput) ?? undefined : undefined);
  const phoneInvalid = !customer && phoneInput.trim() !== '' && !normalizeMyPhone(phoneInput);
  const placeholders = [...text.matchAll(/\[([a-z_]+)\]/g)].map((m) => m[1]!);

  const onOpenWhatsApp = () => {
    // Fire-and-forget logging; the link itself navigates.
    if (customer) {
      customerRepo.logActivity(customer.id, 'whatsapp', `WhatsApp: ${template?.name ?? 'mesej bebas'}`).catch(() => undefined);
      if (followUp && followUp.status === 'pending' && markDone) {
        followUpRepo.complete(followUp.id, { outcome: `WhatsApp dihantar (${template?.name ?? 'mesej bebas'})` }).catch(() => undefined);
      }
    }
    onClose();
  };

  const grouped = TEMPLATE_CATEGORIES.map((c) => ({ c, items: (templates ?? []).filter((t) => t.category === c) })).filter((g) => g.items.length);

  return (
    <Dialog open={open} onClose={onClose} size="lg" title={customer ? `WhatsApp – ${customer.name}` : 'Kongsi melalui WhatsApp'}
      footer={
        <>
          <Button variant="secondary" icon={<Copy className="size-4" />} disabled={!text.trim()}
            onClick={async () => {
              try { await navigator.clipboard.writeText(text); toast.success('Mesej disalin'); }
              catch { toast.error('Tidak dapat menyalin – pilih teks dan salin secara manual'); }
            }}>
            Salin
          </Button>
          <AnchorButton
            href={phoneInvalid ? undefined : whatsappUrl(phone, text)}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={phoneInvalid || !text.trim()}
            variant="whatsapp"
            className={phoneInvalid || !text.trim() ? 'pointer-events-none opacity-50' : undefined}
            icon={<MessageCircle className="size-4" />}
            onClick={onOpenWhatsApp}
            data-testid="open-whatsapp"
          >
            Buka WhatsApp
          </AnchorButton>
        </>
      }>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Template" value={templateId} onChange={(e) => setTemplateId(e.target.value)}
            hint={templates && templates.length === 0 ? 'Tiada template – tambah di Template WhatsApp' : undefined}>
            {grouped.map((g) => (
              <optgroup key={g.c} label={TEMPLATE_CATEGORY_LABELS[g.c]}>
                {g.items.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>
            ))}
            <option value={BLANK}>— Mesej bebas —</option>
          </SelectField>
          {!loan && customer && scenarios && scenarios.length > 0 && (
            <SelectField label="Senario loan" value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
              <option value="">— Tiada —</option>
              {scenarios.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </SelectField>
          )}
          {!customer && (
            <TextField label="No. telefon (pilihan)" type="tel" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)}
              error={phoneInvalid ? 'No. telefon tidak sah' : undefined} hint="Kosongkan untuk pilih kenalan dalam WhatsApp" />
          )}
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Mesej</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} aria-label="Mesej WhatsApp"
            className="block w-full rounded-xl border-0 px-3.5 py-2.5 text-[15px] leading-relaxed ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-navy-500 focus:outline-none" />
          <span className="flex justify-between text-xs text-slate-500"><span>Boleh diedit sebelum dihantar</span><span>{text.length} aksara</span></span>
        </label>

        {placeholders.length > 0 && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              Maklumat belum lengkap: {[...new Set(placeholders)].map((p) => `[${p}]`).join(', ')}.
              {placeholders.some((p) => p.startsWith('sa_') || p === 'dealer' || p === 'cawangan') && <> Lengkapkan profil di <LinkButton to="/settings" variant="ghost" size="sm" className="h-auto px-1 underline">Tetapan</LinkButton>.</>}
              {placeholders.some((p) => ['harga', 'ansuran', 'deposit', 'pinjaman', 'tempoh', 'kadar'].includes(p)) && <> Pilih senario loan atau kira di kalkulator.</>}
              {placeholders.includes('pautan_borang') && <> Isi <b>No. telefon</b> anda di Tetapan → Profil (borang dihantar ke nombor itu).</>}
            </div>
          </div>
        )}

        {followUp && followUp.status === 'pending' && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 accent-navy-900" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} />
            Tandakan follow-up ini selesai selepas buka WhatsApp
          </label>
        )}
        <LinkButton to="/templates" variant="ghost" size="sm" icon={<Settings2 className="size-4" />} onClick={onClose}>Urus template</LinkButton>
      </div>
    </Dialog>
  );
}
