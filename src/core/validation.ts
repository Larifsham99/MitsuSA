/** Malaysian identity & contact validation helpers. */

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

/**
 * Normalises a Malaysian phone number to international format without "+", e.g.
 * "012-345 6789" → "60123456789". Returns null when it cannot be a valid MY number.
 */
export function normalizeMyPhone(input: string): string | null {
  let d = digitsOnly(input);
  if (d.startsWith('60')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  // Mobile: 1X + 7-8 digits. Landline: area code 3-9 + 7-8 digits.
  if (!/^[1-9]\d{7,9}$/.test(d)) return null;
  return `60${d}`;
}

/** Display format: "012-345 6789". */
export function formatMyPhone(normalized: string): string {
  const local = `0${normalized.replace(/^60/, '')}`;
  if (local.startsWith('01')) {
    const prefix = local.slice(0, 3);
    const rest = local.slice(3);
    return rest.length > 4 ? `${prefix}-${rest.slice(0, rest.length - 4)} ${rest.slice(-4)}` : `${prefix}-${rest}`;
  }
  return local;
}

/** MyKad: YYMMDD-PB-###G — 12 digits with a plausible birth date. */
export function isValidMyKad(input: string): boolean {
  const d = digitsOnly(input);
  if (d.length !== 12) return false;
  const month = Number(d.slice(2, 4));
  const day = Number(d.slice(4, 6));
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  return true;
}

export function formatMyKad(input: string): string {
  const d = digitsOnly(input);
  if (d.length !== 12) return input;
  return `${d.slice(0, 6)}-${d.slice(6, 8)}-${d.slice(8)}`;
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}
