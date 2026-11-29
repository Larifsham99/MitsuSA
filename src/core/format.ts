const DAY = 86_400_000;

export function startOfDay(t: number | Date = Date.now()): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDay(t: number | Date = Date.now()): number {
  return startOfDay(t) + DAY - 1;
}

export function startOfMonth(t: number | Date = Date.now()): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function formatDate(t: number, style: 'short' | 'medium' | 'long' = 'medium'): string {
  return new Date(t).toLocaleDateString('ms-MY', { dateStyle: style });
}

export function formatDateTime(t: number): string {
  return new Date(t).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' });
}

/** "Hari ini", "Esok", "Semalam", "3 hari lagi", "2 hari lalu", else a date. */
export function relativeDay(t: number, now = Date.now()): string {
  const diff = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Esok';
  if (diff === -1) return 'Semalam';
  if (diff > 1 && diff <= 7) return `${diff} hari lagi`;
  if (diff < -1 && diff >= -30) return `${-diff} hari lalu`;
  return formatDate(t);
}

/** Local "YYYY-MM-DD" for <input type="date">. */
export function toDateInput(t: number | undefined): string {
  if (t === undefined) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parses "YYYY-MM-DD" as local midnight (not UTC). */
export function fromDateInput(s: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

export function initials(name: string): string {
  const parts = name.replace(/\b(bin|binti|a\/l|a\/p|bt|b\.)\b/gi, ' ').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1]![0] : '')).toUpperCase() || '?';
}
