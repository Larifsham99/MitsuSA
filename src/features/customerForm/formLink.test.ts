import { describe, expect, it } from 'vitest';
import {
  buildFormUrl, decodeSubmission, encodeSubmission, extractPayload, importUrl, parseFormConfig, submissionMessage,
  validateFormValues, valuesToSubmission, type FormValues,
} from './formLink';

const BASE = 'https://larifsham99.github.io/MitsuSA/';
const values: FormValues = {
  salutation: 'Encik', name: 'Ahmad bin Ali', phone: '012-345 6789', icNumber: '900101-14-5678', email: ' A@B.MY ',
  occupation: 'Guru', employer: 'KPM', income: '4,500', address: 'No 1, Jalan Mawar, Shah Alam', model: 'Xpander', notes: 'Mahu test drive', consent: true,
  buyerType: 'individual', companyName: '', companyRegNo: '', pdpa: [],
};

describe('customer self-service form links', () => {
  it('builds and parses the form link (with SA, ref, prefill, models)', () => {
    const url = buildFormUrl(BASE, { saPhone: '60198887777', saName: 'Hafiz', ref: 'c-123', name: 'Ahmad', models: ['Xforce', 'Xpander'] });
    expect(url.startsWith(`${BASE}#/borang?`)).toBe(true);
    expect(parseFormConfig(url.split('#')[1]!)).toEqual({ saPhone: '60198887777', saName: 'Hafiz', ref: 'c-123', name: 'Ahmad', models: ['Xforce', 'Xpander'] });
    expect(parseFormConfig('/borang?sa=123')).toBeNull();
  });

  it('validates required fields, MyKad, e-mail, income and consent', () => {
    expect(validateFormValues(values)).toEqual({});
    const e = validateFormValues({ ...values, name: ' ', phone: '12', icNumber: '1', email: 'x@', income: 'abc', consent: false });
    expect(Object.keys(e).sort()).toEqual(['consent', 'email', 'icNumber', 'income', 'name', 'phone']);
  });

  it('round-trips a submission through the import link and normalises values', () => {
    const sub = valuesToSubmission(values, 'c-123', 1000);
    expect(sub).toMatchObject({ phone: '60123456789', icNumber: '900101145678', email: 'a@b.my', monthlyIncomeSen: 450_000, salutation: 'Encik' });
    const url = importUrl(BASE, sub);
    expect(url).toMatch(/#\/terima\?d=[A-Za-z0-9_-]+$/);
    expect(decodeSubmission(extractPayload(url)!)).toEqual(sub);
  });

  it('finds the payload inside a whole pasted WhatsApp message', () => {
    const msg = submissionMessage(valuesToSubmission(values, undefined, 1), BASE, 'Hafiz');
    expect(msg).toContain('Nama: Encik Ahmad bin Ali');
    expect(msg).toContain('Pendapatan: RM 4,500.00');
    expect(decodeSubmission(extractPayload(msg)!).name).toBe('Ahmad bin Ali');
  });

  it('rejects tampered or invalid links', () => {
    expect(() => decodeSubmission('not-a-payload')).toThrow();
    const bad = encodeSubmission({ ...valuesToSubmission(values), phone: '123' });
    expect(() => decodeSubmission(bad)).toThrow(/tidak sah/);
    const noConsent = btoa(JSON.stringify({ v: 1, name: 'A', phone: '60123456789' })).replace(/=+$/, '');
    expect(() => decodeSubmission(noConsent)).toThrow(/persetujuan/);
  });

  it('keeps links reasonably short for WhatsApp', () => {
    expect(importUrl(BASE, valuesToSubmission(values)).length).toBeLessThan(800);
  });

  it('carries buyer type, company and PDPA purposes through the link (cleaned)', () => {
    const corp = { ...values, buyerType: 'corporate', companyName: 'Ali Trading Sdn Bhd', companyRegNo: '201901000123', pdpa: [7, 0, 2, 2] };
    expect(validateFormValues({ ...corp, companyName: '' }).companyName).toBeTruthy();
    const s = valuesToSubmission(corp, undefined, 1000);
    expect(s.pdpa).toEqual([0, 2, 7]);
    const back = decodeSubmission(encodeSubmission(s));
    expect(back).toMatchObject({ buyerType: 'corporate', companyName: 'Ali Trading Sdn Bhd', companyRegNo: '201901000123', pdpa: [0, 2, 7] });
    // Tampered indexes are dropped; company fields are ignored for individuals.
    expect(decodeSubmission(encodeSubmission({ ...s, pdpa: [1, 99, -1] as number[] })).pdpa).toEqual([1]);
    expect(valuesToSubmission({ ...corp, buyerType: 'individual' }).companyName).toBeUndefined();
    expect(submissionMessage(s, BASE, 'Hafiz')).toContain('PDPA: bersetuju 3/8 tujuan');
  });
});
