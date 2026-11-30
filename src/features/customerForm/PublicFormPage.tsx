import { CheckCircle2, Copy, MessageCircle, ShieldCheck } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { SALUTATIONS } from '@/core/db/types';
import { formatMyPhone } from '@/core/validation';
import { PDPA_PURPOSES } from '@/features/salesOrder/pdpaPurposes';
import { AnchorButton, Button, Card, SelectField, TextAreaField, TextField } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { whatsappUrl } from '@/features/whatsapp/template';
import { appBaseUrl, parseFormConfig, submissionMessage, validateFormValues, valuesToSubmission, type FormErrors, type FormValues } from './formLink';
import { CREDIT } from '@/core/brand';

/**
 * The page a CUSTOMER opens from the SA's link. Standalone: no database, no login, nothing stored on their phone.
 * Their answers go to the SA only through WhatsApp.
 */
export function PublicFormPage() {
  const config = useMemo(() => parseFormConfig(window.location.hash), []);
  const [v, setV] = useState<FormValues>({
    salutation: '', name: config?.name ?? '', phone: '', icNumber: '', email: '', occupation: '', employer: '',
    income: '', address: '', model: '', notes: '', buyerType: 'individual', companyName: '', companyRegNo: '', pdpa: [], consent: false,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string>();
  const [copied, setCopied] = useState(false);
  const set = <K extends keyof FormValues>(k: K, val: FormValues[K]) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };

  if (!config) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-6">
        <Card className="max-w-sm p-6 text-center">
          <h1 className="text-lg font-bold text-navy-900">Pautan borang tidak lengkap</h1>
          <p className="mt-2 text-sm text-slate-600">Sila minta pautan baharu daripada jurujual anda.</p>
        </Card>
      </div>
    );
  }
  const sa = config.saName || 'jurujual anda';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validateFormValues(v);
    setErrors(errs);
    if (Object.keys(errs).length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setMessage(submissionMessage(valuesToSubmission(v, config.ref), appBaseUrl(), config.saName));
  };

  return (
    <div className="min-h-dvh bg-slate-100 pb-10">
      <header className="bg-navy-900 px-4 pt-6 pb-8 text-white pt-safe">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <LogoMark className="size-10 rounded-xl" />
          <div>
            <h1 className="text-lg font-bold">Borang maklumat pelanggan</h1>
            <p className="text-sm text-white/70">Untuk {sa}{config.saPhone ? ` · ${formatMyPhone(config.saPhone)}` : ''}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-4 max-w-lg space-y-4 px-4">
        {message ? (
          <Card className="space-y-4 p-5" data-testid="form-ready">
            <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 className="size-5" /><b>Hampir siap!</b></div>
            <p className="text-sm text-slate-600">Tekan butang di bawah. WhatsApp akan dibuka dengan maklumat anda – tekan <b>Hantar</b> di WhatsApp.</p>
            <AnchorButton href={whatsappUrl(config.saPhone, message)} target="_blank" rel="noopener noreferrer" variant="whatsapp" size="lg" block
              icon={<MessageCircle className="size-5" />} data-testid="send-to-sa">
              Hantar kepada {sa} melalui WhatsApp
            </AnchorButton>
            <Button variant="secondary" block icon={<Copy className="size-4" />} onClick={async () => {
              try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setCopied(false); }
            }}>{copied ? 'Disalin – tampal dalam WhatsApp' : 'Salin mesej'}</Button>
            <Button variant="ghost" block onClick={() => setMessage(undefined)}>Ubah maklumat</Button>
          </Card>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <SelectField label="Panggilan" value={v.salutation} onChange={(e) => set('salutation', e.target.value)}>
                <option value="">— Pilih —</option>
                {SALUTATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </SelectField>
              <TextField label="Nama penuh (seperti MyKad)" required value={v.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoComplete="name" />
              <TextField label="No. telefon" required type="tel" inputMode="tel" placeholder="012-345 6789" value={v.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} autoComplete="tel" />
              <TextField label="No. MyKad" inputMode="numeric" placeholder="900101-14-5678" value={v.icNumber} onChange={(e) => set('icNumber', e.target.value)} error={errors.icNumber} />
              <TextField label="E-mel" type="email" value={v.email} onChange={(e) => set('email', e.target.value)} error={errors.email} autoComplete="email" />
              {config.models.length > 0 ? (
                <SelectField label="Model diminati" value={v.model} onChange={(e) => set('model', e.target.value)}>
                  <option value="">— Belum pasti —</option>
                  {config.models.map((m) => <option key={m} value={m}>{m}</option>)}
                </SelectField>
              ) : (
                <TextField label="Model diminati" value={v.model} onChange={(e) => set('model', e.target.value)} />
              )}
            </Card>
            <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <TextField label="Pekerjaan" value={v.occupation} onChange={(e) => set('occupation', e.target.value)} />
              <TextField label="Majikan / nama syarikat" value={v.employer} onChange={(e) => set('employer', e.target.value)} />
              <TextField label="Pendapatan bulanan (RM)" inputMode="decimal" placeholder="cth: 4500" value={v.income} onChange={(e) => set('income', e.target.value)} error={errors.income} />
              <div className="sm:col-span-2"><TextAreaField label="Alamat" value={v.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" /></div>
              <div className="sm:col-span-2"><TextAreaField label="Soalan / catatan" value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="cth: Mahu test drive hujung minggu" /></div>
            </Card>
            <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <fieldset className="sm:col-span-2">
                <legend className="mb-1.5 text-sm font-medium text-slate-700">Pembelian atas nama</legend>
                <div className="flex gap-2">
                  {([['individual', 'Individu'], ['corporate', 'Syarikat']] as const).map(([val, text]) => (
                    <button key={val} type="button" aria-pressed={v.buyerType === val} onClick={() => set('buyerType', val)}
                      className={`rounded-xl px-3.5 py-2 text-sm font-medium ring-1 ring-inset ${v.buyerType === val ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-700 ring-slate-300'}`}>
                      {text}
                    </button>
                  ))}
                </div>
              </fieldset>
              {v.buyerType === 'corporate' && (
                <>
                  <TextField label="Nama syarikat" required value={v.companyName} onChange={(e) => set('companyName', e.target.value)} error={errors.companyName} />
                  <TextField label="No. pendaftaran syarikat (SSM)" required value={v.companyRegNo} onChange={(e) => set('companyRegNo', e.target.value)} error={errors.companyRegNo} />
                </>
              )}
            </Card>
            <Card className="space-y-3 p-5">
              <div>
                <h2 className="text-sm font-semibold text-navy-900">Notis Privasi (PDPA)</h2>
                <p className="mt-0.5 text-xs text-slate-500">Saya bersetuju data peribadi saya diproses oleh pengedar untuk tujuan berikut (tanda yang bersesuaian):</p>
              </div>
              <div className="space-y-2" data-testid="pdpa-purposes">
                {PDPA_PURPOSES.map((p, i) => (
                  <label key={p} className="flex items-start gap-3 text-sm text-slate-700">
                    <input type="checkbox" className="mt-0.5 size-5 accent-navy-900" checked={v.pdpa.includes(i)}
                      onChange={(e) => set('pdpa', e.target.checked ? [...v.pdpa, i] : v.pdpa.filter((x) => x !== i))} />
                    <span>{p}</span>
                  </label>
                ))}
              </div>
              <button type="button" className="text-sm font-medium text-navy-700 underline" onClick={() => set('pdpa', v.pdpa.length === PDPA_PURPOSES.length ? [] : PDPA_PURPOSES.map((_, i) => i))}>
                {v.pdpa.length === PDPA_PURPOSES.length ? 'Kosongkan semua' : 'Tanda semua'}
              </button>
            </Card>
            <Card className="space-y-3 p-5">
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input type="checkbox" className="mt-0.5 size-5 accent-navy-900" checked={v.consent} onChange={(e) => set('consent', e.target.checked)} aria-label="Persetujuan" />
                <span>Saya bersetuju maklumat ini dihantar kepada {sa} dan digunakan untuk urusan pembelian kenderaan saya.</span>
              </label>
              {errors.consent && <p className="text-xs font-medium text-brand-700" role="alert">{errors.consent}</p>}
              <p className="flex gap-2 text-xs text-slate-500"><ShieldCheck className="size-4 shrink-0 text-emerald-600" />Maklumat dihantar terus melalui WhatsApp anda. Tiada apa-apa disimpan di laman ini.</p>
            </Card>
            <Button type="submit" size="lg" block>Semak & hantar</Button>
          </form>
        )}
        <p className="pt-6 pb-2 text-center text-xs text-slate-400">MitsuSA · {CREDIT}</p>
      </main>
    </div>
  );
}
