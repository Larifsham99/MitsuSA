import { CheckCircle2, Circle, Download, Eye, FileText, Image as ImageIcon, Share2, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocumentInfo, ID } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { Button, Card, CardHeader, Dialog, EmptyState, SelectField, cn, useConfirm, useToast } from '@/components/ui';
import { useDocuments } from '@/features/applications/hooks';
import { useKey } from '@/features/security/VaultProvider';
import { useSettings } from '@/features/settings/useSettings';
import { checklistProgress, documentRepo } from './documentRepo';
import { formatBytes, maybeCompressImage } from './image';

interface Props {
  customerId: ID;
  applicationId?: ID;
  /** Checklist pre-selected (e.g. from the loan application). */
  checklistId?: string;
  title?: string;
}

function DocumentViewer({ doc, onClose }: { doc: DocumentInfo | undefined; onClose: () => void }) {
  const key = useKey();
  const toast = useToast();
  const [url, setUrl] = useState<string>();
  const [file, setFile] = useState<File>();

  useEffect(() => {
    if (!doc) return;
    let revoked = false;
    let objectUrl: string | undefined;
    documentRepo.open(key, doc.id).then(
      (f) => {
        if (revoked) return;
        objectUrl = URL.createObjectURL(f);
        setFile(f);
        setUrl(objectUrl);
      },
      (e) => toast.error(e instanceof Error ? e.message : 'Gagal membuka dokumen'),
    );
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl); // never leave decrypted data lying around
      setUrl(undefined);
      setFile(undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, key]);

  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  return (
    <Dialog open={!!doc} onClose={onClose} size="lg" title={doc?.fileName ?? ''}
      footer={
        <>
          {canShare && (
            <Button variant="secondary" icon={<Share2 className="size-4" />} onClick={() => navigator.share({ files: [file!], title: file!.name }).catch(() => undefined)}>Kongsi</Button>
          )}
          {url && <a href={url} download={doc?.fileName} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white"><Download className="size-4" />Muat turun</a>}
        </>
      }>
      {!url ? (
        <p className="py-10 text-center text-sm text-slate-500">Menyahsulit…</p>
      ) : doc?.mime.startsWith('image/') ? (
        <img src={url} alt={doc.fileName} className="mx-auto max-h-[60dvh] rounded-xl object-contain" data-testid="doc-preview" />
      ) : (
        <div className="space-y-3 text-center">
          <object data={url} type="application/pdf" className="h-[60dvh] w-full rounded-xl ring-1 ring-slate-200" aria-label={doc?.fileName}>
            <p className="py-6 text-sm text-slate-500">Pratonton PDF tidak disokong pada browser ini. Gunakan "Muat turun" atau "Kongsi".</p>
          </object>
        </div>
      )}
    </Dialog>
  );
}

export function DocumentsCard({ customerId, applicationId, checklistId, title = 'Dokumen' }: Props) {
  const key = useKey();
  const toast = useToast();
  const confirm = useConfirm();
  const settings = useSettings();
  const { data: docs } = useDocuments(customerId);
  const [selectedChecklist, setSelectedChecklist] = useState(checklistId ?? settings.documentChecklists[0]?.id ?? '');
  const [uploadType, setUploadType] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<DocumentInfo>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (checklistId) setSelectedChecklist(checklistId); }, [checklistId]);

  const typeLabel = useMemo(() => new Map(settings.documentTypes.map((t) => [t.id, t.label])), [settings.documentTypes]);
  const checklist = settings.documentChecklists.find((c) => c.id === selectedChecklist);
  const progress = checklist && docs ? checklistProgress(checklist.typeIds, docs) : undefined;
  const totalSize = (docs ?? []).reduce((s, d) => s + d.size, 0);

  const pick = (typeId: string) => {
    setUploadType(typeId);
    inputRef.current?.click();
  };

  const onFiles = async (files: FileList | null) => {
    const typeId = uploadType ?? 'other';
    if (!files?.length) return;
    setBusy(true);
    let ok = 0;
    for (const f of Array.from(files)) {
      try {
        const prepared = await maybeCompressImage(f);
        await documentRepo.add(key, {
          customerId, applicationId, typeId, typeLabel: typeLabel.get(typeId) ?? 'Lain-lain',
          fileName: prepared.fileName, mime: prepared.mime, bytes: prepared.bytes,
        });
        ok++;
      } catch (e) {
        toast.error(`${f.name}: ${e instanceof Error ? e.message : 'gagal dimuat naik'}`);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
    if (ok) toast.success(`${ok} dokumen disimpan (dienkrip)`);
  };

  const docsOf = (typeId: string) => (docs ?? []).filter((d) => d.typeId === typeId);
  const otherDocs = (docs ?? []).filter((d) => !checklist?.typeIds.includes(d.typeId));

  const row = (d: DocumentInfo) => (
    <li key={d.id} className="flex items-center gap-2 py-1.5 pl-7 text-sm" data-testid="doc-item">
      {d.mime.startsWith('image/') ? <ImageIcon className="size-4 shrink-0 text-slate-400" /> : <FileText className="size-4 shrink-0 text-slate-400" />}
      <button type="button" className="min-w-0 flex-1 truncate text-left text-navy-800 hover:underline" onClick={() => setViewing(d)}>{d.fileName}</button>
      <span className="shrink-0 text-xs text-slate-400">{formatBytes(d.size)} · {formatDate(d.createdAt, 'short')}</span>
      <button type="button" aria-label={`Lihat ${d.fileName}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => setViewing(d)}><Eye className="size-4" /></button>
      <button type="button" aria-label={`Padam ${d.fileName}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
        onClick={async () => {
          if (!(await confirm({ title: 'Padam dokumen?', message: d.fileName, confirmLabel: 'Padam', tone: 'danger' }))) return;
          await documentRepo.remove(d.id);
          toast.success('Dokumen dipadam');
        }}>
        <Trash2 className="size-4" />
      </button>
    </li>
  );

  return (
    <Card>
      <CardHeader title={title} subtitle={docs ? `${docs.length} fail · ${formatBytes(totalSize)} · dienkrip` : undefined}
        action={<Button size="sm" variant="secondary" loading={busy} icon={<Upload className="size-4" />} onClick={() => pick('other')}>Muat naik</Button>} />
      <input ref={inputRef} type="file" accept="image/*,application/pdf" multiple className="hidden" data-testid="doc-input" onChange={(e) => onFiles(e.target.files)} />
      <div className="space-y-3 px-4 pb-4">
        {settings.documentChecklists.length > 0 && (
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <SelectField label="Senarai semak" value={selectedChecklist} onChange={(e) => setSelectedChecklist(e.target.value)}>
                <option value="">— Tiada —</option>
                {settings.documentChecklists.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectField>
            </div>
            {progress && (
              <p className={cn('pb-3 text-sm font-semibold', progress.missing.length ? 'text-amber-700' : 'text-emerald-700')} data-testid="checklist-progress">
                {progress.done.length}/{checklist!.typeIds.length} lengkap
              </p>
            )}
          </div>
        )}
        {checklist && (
          <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
            {checklist.typeIds.map((t) => {
              const list = docsOf(t);
              return (
                <li key={t} className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    {list.length ? <CheckCircle2 className="size-5 text-emerald-600" /> : <Circle className="size-5 text-slate-300" />}
                    <span className={cn('flex-1 text-sm font-medium', list.length ? 'text-navy-900' : 'text-slate-500')}>{typeLabel.get(t) ?? t}</span>
                    <Button size="sm" variant="ghost" icon={<Upload className="size-3.5" />} onClick={() => pick(t)} disabled={busy} aria-label={`Muat naik ${typeLabel.get(t) ?? t}`}>
                      {list.length ? 'Tambah' : 'Muat naik'}
                    </Button>
                  </div>
                  {list.length > 0 && <ul>{list.map(row)}</ul>}
                </li>
              );
            })}
          </ul>
        )}
        {otherDocs.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">{checklist ? 'Dokumen lain' : 'Semua dokumen'}</p>
            <ul>{otherDocs.map((d) => (
              <div key={d.id}>
                <p className="pt-1 pl-7 text-[11px] text-slate-400">{d.typeLabel}</p>
                {row(d)}
              </div>
            ))}</ul>
          </div>
        )}
        {docs && docs.length === 0 && !checklist && <EmptyState icon={FileText} title="Tiada dokumen" className="py-6" />}
        <p className="text-[11px] text-slate-400">Gambar besar dimampatkan secara automatik. Maks 10 MB setiap fail. Fail dienkrip dalam peranti ini.</p>
      </div>
      <DocumentViewer doc={viewing} onClose={() => setViewing(undefined)} />
    </Card>
  );
}
