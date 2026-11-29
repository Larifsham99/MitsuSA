import { describe, expect, it } from 'vitest';
import { formatMyKad, formatMyPhone, isValidEmail, isValidMyKad, normalizeMyPhone } from './validation';

describe('validation', () => {
  it('normalises Malaysian phone numbers', () => {
    expect(normalizeMyPhone('012-345 6789')).toBe('60123456789');
    expect(normalizeMyPhone('+60 11-2345 6789')).toBe('601123456789');
    expect(normalizeMyPhone('60123456789')).toBe('60123456789');
    expect(normalizeMyPhone('03-2345 6789')).toBe('60323456789');
    expect(normalizeMyPhone('123')).toBeNull();
    expect(normalizeMyPhone('')).toBeNull();
  });
  it('formats phone numbers for display', () => {
    expect(formatMyPhone('60123456789')).toBe('012-345 6789');
    expect(formatMyPhone('601123456789')).toBe('011-2345 6789');
  });
  it('validates MyKad', () => {
    expect(isValidMyKad('900101-14-5678')).toBe(true);
    expect(isValidMyKad('901301145678')).toBe(false);
    expect(isValidMyKad('12345')).toBe(false);
    expect(formatMyKad('900101145678')).toBe('900101-14-5678');
  });
  it('validates email', () => {
    expect(isValidEmail('a@b.my')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
  });
});
