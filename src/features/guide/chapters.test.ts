import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDE_CHAPTERS } from './chapters';

const appRoutes = readFileSync('src/app/App.tsx', 'utf8');
const quoted = (s: string) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);

describe('guide content', () => {
  it('has unique ids and every chapter has steps and at least one action', () => {
    expect(new Set(GUIDE_CHAPTERS.map((c) => c.id)).size).toBe(GUIDE_CHAPTERS.length);
    for (const c of GUIDE_CHAPTERS) {
      expect(c.steps.length).toBeGreaterThan(0);
      expect(c.actions.length).toBeGreaterThan(0);
    }
  });

  it('every action links to a real route', () => {
    for (const c of GUIDE_CHAPTERS) for (const a of c.actions) {
      const path = a.to.split('?')[0]!.replace(/^\//, '');
      if (path === '') continue;
      expect(appRoutes, `route for "${a.label}" (${a.to})`).toContain(`path="${path}"`);
    }
  });

  it('every quoted button label in the steps exists somewhere in the UI source', async () => {
    const { execSync } = await import('node:child_process');
    // Exclude the guide itself and tests, otherwise every label would trivially "exist".
    const ui = execSync("grep -rh --include=*.tsx --include=*.ts --exclude=chapters.ts --exclude=*.test.ts --exclude=GuidePage.tsx '' src/features src/app src/components", { encoding: 'utf8', maxBuffer: 50_000_000 });
    expect(ui).not.toContain('GUIDE_CHAPTERS: GuideChapter[]');
    const missing: string[] = [];
    for (const c of GUIDE_CHAPTERS) for (const s of c.steps) for (const label of quoted(s)) {
      if (!ui.includes(label)) missing.push(`${c.id}: "${label}"`);
    }
    expect(missing).toEqual([]);
  });
});
