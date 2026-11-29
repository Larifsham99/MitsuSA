import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, TextField, useConfirm } from '@/components/ui';
import { ListEditor } from './ListEditor';
import type { DocumentChecklist, DocumentType } from './settingsRepo';

function slug(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'jenis';
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}_${i}`;
  return id;
}

export function DocumentSettings({ types: savedTypes, checklists: savedChecklists, onTypes: saveTypes, onChecklists: saveChecklists }: {
  types: DocumentType[]; checklists: DocumentChecklist[];
  onTypes: (t: DocumentType[]) => void; onChecklists: (c: DocumentChecklist[]) => void;
}) {
  const confirm = useConfirm();
  const [newName, setNewName] = useState('');
  // Optimistic local copies so checkboxes respond instantly while the save round-trips through IndexedDB.
  const [types, setTypes] = useState(savedTypes);
  const [checklists, setChecklists] = useState(savedChecklists);
  useEffect(() => setTypes(savedTypes), [savedTypes]);
  useEffect(() => setChecklists(savedChecklists), [savedChecklists]);
  const onTypes = (t: DocumentType[]) => { setTypes(t); saveTypes(t); };
  const onChecklists = (c: DocumentChecklist[]) => { setChecklists(c); saveChecklists(c); };

  return (
    <div className="space-y-5">
      <ListEditor
        label="Jenis dokumen"
        placeholder="cth: Penyata KWSP"
        items={types.map((t) => t.label)}
        onChange={(labels) => {
          const byLabel = new Map(types.map((t) => [t.label, t]));
          const taken = new Set(types.map((t) => t.id));
          const next = labels.map((l) => byLabel.get(l) ?? (() => { const id = slug(l, taken); taken.add(id); return { id, label: l }; })());
          const removed = new Set(types.filter((t) => !labels.includes(t.label)).map((t) => t.id));
          onTypes(next);
          // Keep checklists consistent with the type list.
          if (removed.size) onChecklists(checklists.map((c) => ({ ...c, typeIds: c.typeIds.filter((id) => !removed.has(id)) })));
        }}
      />
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-700">Senarai semak dokumen</p>
        {checklists.map((c) => (
          <div key={c.id} className="rounded-xl p-3 ring-1 ring-slate-200" data-testid="checklist-editor">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-navy-900">{c.name}</p>
              <button type="button" aria-label={`Padam senarai ${c.name}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                onClick={async () => { if (await confirm({ title: 'Padam senarai semak?', message: c.name, confirmLabel: 'Padam', tone: 'danger' })) onChecklists(checklists.filter((x) => x.id !== c.id)); }}>
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
              {types.map((t) => (
                <label key={t.id} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" className="size-4 accent-navy-900" checked={c.typeIds.includes(t.id)}
                    onChange={(e) => onChecklists(checklists.map((x) => x.id === c.id ? { ...x, typeIds: e.target.checked ? [...x.typeIds, t.id] : x.typeIds.filter((i) => i !== t.id) } : x))} />
                  {t.label}
                </label>
              ))}
            </div>
          </div>
        ))}
        <form className="flex items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          onChecklists([...checklists, { id: slug(newName, new Set(checklists.map((c) => c.id))), name: newName.trim(), typeIds: [] }]);
          setNewName('');
        }}>
          <div className="flex-1"><TextField label="Senarai semak baharu" placeholder="cth: Kakitangan kerajaan" value={newName} onChange={(e) => setNewName(e.target.value)} /></div>
          <Button type="submit" variant="secondary" icon={<Plus className="size-4" />} disabled={!newName.trim()}>Tambah</Button>
        </form>
      </div>
    </div>
  );
}
