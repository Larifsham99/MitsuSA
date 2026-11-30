import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ID, MessageTemplate, TemplateCategory } from '@/core/db/types';
import { DEFAULT_TEMPLATES } from './defaultTemplates';
import { TEMPLATE_VARIABLES, templateVariablesUsed } from './template';

export type TemplateInput = { name: string; category: TemplateCategory; body: string };
const SEEDED_FLAG = 'templatesSeeded';
const VERSION_KEY = 'templatesVersion';
export const TEMPLATES_VERSION = 2;
export const MAX_TEMPLATE_LENGTH = 3000;

export function validateTemplate(t: TemplateInput): string | undefined {
  if (!t.name.trim()) return 'Nama template diperlukan';
  if (!t.body.trim()) return 'Isi mesej diperlukan';
  if (t.body.length > MAX_TEMPLATE_LENGTH) return `Mesej terlalu panjang (maks ${MAX_TEMPLATE_LENGTH} aksara)`;
  const known = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key));
  const unknown = templateVariablesUsed(t.body).filter((v) => !known.has(v));
  if (unknown.length) return `Pembolehubah tidak dikenali: ${unknown.map((u) => `{{${u}}}`).join(', ')}`;
  return undefined;
}

export function createTemplateRepo(database: MitsuDB = db) {
  async function addMany(items: TemplateInput[]) {
    const now = Date.now();
    const start = (await database.messageTemplates.count()) + 1;
    await database.messageTemplates.bulkAdd(items.map((t, i) => ({ ...t, id: newId(), sortOrder: start + i, createdAt: now, updatedAt: now })));
  }
  return {
    /** Seeds default templates once (a user who deletes them all won't get them back automatically). */
    async ensureDefaults(): Promise<void> {
      await database.transaction('rw', database.meta, database.messageTemplates, async () => {
        const strip = ({ since: _s, ...t }: (typeof DEFAULT_TEMPLATES)[number]) => { void _s; return t; };
        if (!(await database.meta.get(SEEDED_FLAG))) {
          if ((await database.messageTemplates.count()) === 0) await addMany(DEFAULT_TEMPLATES.map(strip));
          await database.meta.bulkPut([{ key: SEEDED_FLAG, value: true }, { key: VERSION_KEY, value: TEMPLATES_VERSION }]);
          return;
        }
        // Existing users: add templates introduced after their version (if they don't already have that name).
        const version = ((await database.meta.get(VERSION_KEY))?.value as number | undefined) ?? 1;
        if (version >= TEMPLATES_VERSION) return;
        const names = new Set((await database.messageTemplates.toArray()).map((t) => t.name.toLowerCase()));
        const fresh = DEFAULT_TEMPLATES.filter((t) => (t.since ?? 1) > version && !names.has(t.name.toLowerCase()));
        if (fresh.length) await addMany(fresh.map(strip));
        await database.meta.put({ key: VERSION_KEY, value: TEMPLATES_VERSION });
      });
    },
    /** Adds back any default template whose name is missing. Returns how many were added. */
    async restoreDefaults(): Promise<number> {
      const names = new Set((await database.messageTemplates.toArray()).map((t) => t.name.toLowerCase()));
      const missing = DEFAULT_TEMPLATES.filter((t) => !names.has(t.name.toLowerCase())).map(({ since: _s, ...t }) => { void _s; return t; });
      if (missing.length) await addMany(missing);
      return missing.length;
    },
    async create(t: TemplateInput): Promise<ID> {
      const err = validateTemplate(t);
      if (err) throw new Error(err);
      const now = Date.now();
      const rec: MessageTemplate = { ...t, name: t.name.trim(), id: newId(), sortOrder: (await database.messageTemplates.count()) + 1, createdAt: now, updatedAt: now };
      await database.messageTemplates.add(rec);
      return rec.id;
    },
    async update(id: ID, t: TemplateInput): Promise<void> {
      const err = validateTemplate(t);
      if (err) throw new Error(err);
      await database.messageTemplates.update(id, { ...t, name: t.name.trim(), updatedAt: Date.now() });
    },
    async remove(id: ID): Promise<void> {
      await database.messageTemplates.delete(id);
    },
  };
}

export const templateRepo = createTemplateRepo();
