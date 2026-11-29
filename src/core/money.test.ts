import { describe, expect, it } from 'vitest';
import { formatRM, parseRM, senToInput } from './money';

describe('money', () => {
  it('parses common RM inputs to integer sen', () => {
    expect(parseRM('98,800.50')).toBe(9880050);
    expect(parseRM('RM 98800')).toBe(9880000);
    expect(parseRM('0.1')).toBe(10);
    expect(parseRM('0.05')).toBe(5);
    expect(parseRM('  1 234 ')).toBe(123400);
  });
  it('rejects invalid inputs', () => {
    expect(parseRM('')).toBeNull();
    expect(parseRM('abc')).toBeNull();
    expect(parseRM('1.234')).toBeNull();
    expect(parseRM('1.2.3')).toBeNull();
  });
  it('avoids float errors (0.1 + 0.2)', () => {
    expect(parseRM('0.1')! + parseRM('0.2')!).toBe(parseRM('0.3'));
  });
  it('formats sen as RM', () => {
    expect(formatRM(9880050)).toBe('RM 98,800.50');
    expect(formatRM(-150)).toBe('-RM 1.50');
    expect(formatRM(9880050, { decimals: false })).toBe('RM 98,801');
  });
  it('round-trips through input strings', () => {
    for (const v of [0, 5, 99, 100, 9880050]) expect(parseRM(senToInput(v))).toBe(v);
    expect(senToInput(undefined)).toBe('');
  });
});
