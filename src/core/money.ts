/**
 * All money in MitsuSA is stored as integer SEN (1 RM = 100 sen) to avoid floating-point errors.
 */
export type Sen = number;

const rmFormatter = new Intl.NumberFormat('ms-MY', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rmFormatterNoDecimals = new Intl.NumberFormat('ms-MY', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Formats sen as "RM 98,800.00". */
export function formatRM(sen: Sen, opts: { decimals?: boolean } = {}): string {
  if (!Number.isFinite(sen)) return 'RM –';
  const rm = sen / 100;
  const body = (opts.decimals === false ? rmFormatterNoDecimals : rmFormatter).format(Math.abs(rm));
  return `${sen < 0 ? '-' : ''}RM ${body}`;
}

/**
 * Parses user input like "98,800.50", "RM 98800", "98800.5" into sen.
 * Returns null for empty or invalid input. Rejects more than 2 decimal places.
 */
export function parseRM(input: string): Sen | null {
  const cleaned = input.replace(/rm/gi, '').replace(/[\s,]/g, '');
  if (cleaned === '') return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith('-');
  const [whole = '0', frac = ''] = cleaned.replace('-', '').split('.');
  const sen = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(sen)) return null;
  return negative ? -sen : sen;
}

/** Sen → editable string without thousands separators, e.g. 9880050 → "98800.50". */
export function senToInput(sen: Sen | undefined | null): string {
  if (sen === undefined || sen === null || !Number.isFinite(sen)) return '';
  const abs = Math.abs(sen);
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return sen < 0 ? `-${s}` : s;
}
