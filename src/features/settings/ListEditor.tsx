import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui';

/** Edits a list of short labels (lead sources, segments). */
export function ListEditor({ items, onChange, label, placeholder }: { items: string[]; onChange: (items: string[]) => void; label: string; placeholder: string }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();

  const add = (e: FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (!v) return;
    if (items.some((i) => i.toLowerCase() === v.toLowerCase())) return setError('Sudah ada dalam senarai');
    onChange([...items, v]);
    setDraft('');
    setError(undefined);
  };

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-slate-700">{label}</p>
      <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={label}>
        {items.map((i) => (
          <li key={i} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-1 pl-3 text-sm text-slate-700">
            {i}
            <button type="button" aria-label={`Buang ${i}`} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-brand-700" onClick={() => onChange(items.filter((x) => x !== i))}>
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-slate-400">Senarai kosong</li>}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setError(undefined); }}
          placeholder={placeholder}
          aria-label={`Tambah ${label.toLowerCase()}`}
          className="block h-10 min-w-0 flex-1 rounded-xl border-0 px-3 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-navy-500 focus:outline-none"
        />
        <Button type="submit" size="sm" variant="secondary" className="h-10" icon={<Plus className="size-4" />} disabled={!draft.trim()}>Tambah</Button>
      </form>
      {error && <p className="mt-1 text-xs text-brand-700">{error}</p>}
    </div>
  );
}
