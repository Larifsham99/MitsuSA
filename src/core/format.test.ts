import { describe, expect, it } from 'vitest';
import { fromDateInput, initials, relativeDay, startOfDay, toDateInput } from './format';

describe('format', () => {
  const now = new Date(2026, 10, 29, 15, 0).getTime();
  it('relative days', () => {
    expect(relativeDay(new Date(2026, 10, 29, 8).getTime(), now)).toBe('Hari ini');
    expect(relativeDay(new Date(2026, 10, 30).getTime(), now)).toBe('Esok');
    expect(relativeDay(new Date(2026, 10, 28).getTime(), now)).toBe('Semalam');
    expect(relativeDay(new Date(2026, 11, 2).getTime(), now)).toBe('3 hari lagi');
    expect(relativeDay(new Date(2026, 10, 25).getTime(), now)).toBe('4 hari lalu');
  });
  it('date input round-trips in local time', () => {
    const t = fromDateInput('2026-11-29')!;
    expect(t).toBe(startOfDay(now));
    expect(toDateInput(t)).toBe('2026-11-29');
    expect(fromDateInput('bad')).toBeUndefined();
  });
  it('initials skip bin/binti', () => {
    expect(initials('Ahmad bin Ali')).toBe('AA');
    expect(initials('Siti Nur Aminah binti Hassan')).toBe('SH');
    expect(initials('Raj')).toBe('R');
  });
});
