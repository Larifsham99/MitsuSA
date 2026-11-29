import { FileText, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TEMPLATE_CATEGORIES, type MessageTemplate, type TemplateCategory } from '@/core/db/types';
import { Badge, Button, Card, Dialog, EmptyState, LoadingState, PageHeader, SelectField, TextField, useConfirm, useToast } from '@/components/ui';
import { useTemplates } from '@/features/followups/hooks';
import { TEMPLATE_CATEGORY_LABELS } from './labels';
import { TEMPLATE_VARIABLES, renderTemplate, sampleValues } from './template';
import { MAX_TEMPLATE_LENGTH, templateRepo, validateTemplate } from './templateRepo';

function TemplateDialog({ open, onClose, template }: { open: boolean; onClose: () => void; template?: MessageTemplate }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('follow_up');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) { setName(template?.name ?? ''); setCategory(template?.category ?? 'follow_up'); setBody(template?.body ?? ''); setError(undefined); }
  }, [open, template]);

  const preview = useMemo(() => renderTemplate(body, sampleValues()).text, [body]);

  const insert = (v: string) => {
    const el = ref.current;
    const token = `{{${v}}}`;
    if (!el) return setBody((b) => b + token);
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + token.length, start + token.length); });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = { name, category, body };
    const err = validateTemplate(input);
    if (err) return setError(err);
    setSaving(true);
    try {
      if (template) await templateRepo.update(template.id, input); else await templateRepo.create(input);
      toast.success('Template disimpan');
      onClose();
    } catch (er) {
      setError(er instanceof Error ? er.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} size="lg" title={template ? 'Edit Template' : 'Template Baharu'}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="tpl-form" loading={saving}>Simpan</Button></>}>
      <form id="tpl-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Nama template" required value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} />
          <SelectField label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as TemplateCategory)}>
            {TEMPLATE_CATEGORIES.map((c) => <option key={c} value={c}>{TEMPLATE_CATEGORY_LABELS[c]}</option>)}
          </SelectField>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Masukkan maklumat automatik</p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_VARIABLES.map((v) => (
              <button key={v.key} type="button" onClick={() => insert(v.key)} title={`{{${v.key}}}`}
                className="rounded-full bg-navy-50 px-2.5 py-1 text-xs font-medium text-navy-800 hover:bg-navy-100">+ {v.label}</button>
            ))}
          </div>
        </div>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Isi mesej</span>
          <textarea ref={ref} value={body} onChange={(e) => { setBody(e.target.value); setError(undefined); }} rows={8} maxLength={MAX_TEMPLATE_LENGTH} aria-label="Isi mesej"
            className="block w-full rounded-xl border-0 px-3.5 py-2.5 font-mono text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-navy-500 focus:outline-none" />
          <span className="text-xs text-slate-500">*tebal* _condong_ ikut format WhatsApp · {body.length}/{MAX_TEMPLATE_LENGTH}</span>
        </label>
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Pratonton (data contoh)</p>
          <div className="rounded-2xl rounded-tl-sm bg-[#dcf8c6] p-3 text-sm whitespace-pre-wrap text-charcoal-900" data-testid="template-preview">{preview || '…'}</div>
        </div>
      </form>
    </Dialog>
  );
}

export function TemplatesPage() {
  const templates = useTemplates();
  const confirm = useConfirm();
  const toast = useToast();
  const [dlg, setDlg] = useState<{ open: boolean; template?: MessageTemplate }>({ open: false });

  return (
    <div className="space-y-4">
      <PageHeader title="Template WhatsApp" subtitle="Mesej pantas dengan maklumat diisi automatik" back="/more"
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setDlg({ open: true })}>Template</Button>} />
      {!templates ? <LoadingState /> : templates.length === 0 ? (
        <Card><EmptyState icon={FileText} title="Tiada template" description="Cipta template sendiri atau pulihkan template lalai."
          action={<div className="flex gap-2"><Button icon={<Plus className="size-4" />} onClick={() => setDlg({ open: true })}>Cipta</Button>
            <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={async () => toast.success(`${await templateRepo.restoreDefaults()} template dipulihkan`)}>Pulihkan lalai</Button></div>} /></Card>
      ) : (
        <>
          {TEMPLATE_CATEGORIES.map((c) => {
            const items = templates.filter((t) => t.category === c);
            if (!items.length) return null;
            return (
              <section key={c}>
                <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{TEMPLATE_CATEGORY_LABELS[c]}</h2>
                <div className="space-y-2">
                  {items.map((t) => (
                    <Card key={t.id} className="p-4" data-testid="template-card">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-navy-900">{t.name}</p>
                        <div className="-mt-1 -mr-2 flex">
                          <Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`} onClick={() => setDlg({ open: true, template: t })}><Pencil className="size-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={`Padam ${t.name}`} onClick={async () => {
                            if (!(await confirm({ title: 'Padam template?', message: t.name, confirmLabel: 'Padam', tone: 'danger' }))) return;
                            await templateRepo.remove(t.id); toast.success('Template dipadam');
                          }}><Trash2 className="size-4" /></Button>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-slate-500">{t.body}</p>
                    </Card>
                  ))}
                </div>
              </section>
            );
          })}
          <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" />}
            onClick={async () => { const n = await templateRepo.restoreDefaults(); toast.success(n ? `${n} template lalai dipulihkan` : 'Semua template lalai sudah ada'); }}>
            Pulihkan template lalai yang dipadam
          </Button>
          <p className="text-xs text-slate-500"><Badge>Nota</Badge> Mesej dihantar melalui pautan WhatsApp biasa (wa.me) – tiada API berbayar.</p>
        </>
      )}
      <TemplateDialog open={dlg.open} template={dlg.template} onClose={() => setDlg({ open: false })} />
    </div>
  );
}
