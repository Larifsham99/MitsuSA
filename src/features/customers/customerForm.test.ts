import { describe, expect, it } from 'vitest';
import type { Customer } from '@/core/db/types';
import { customerToForm, emptyCustomerForm, findDuplicatePhone, formToInput, validateCustomerForm } from './customerForm';

describe('customer form', () => {
  it('requires name and valid phone', () => {
    const e = validateCustomerForm(emptyCustomerForm());
    expect(e.name).toBeDefined();
    expect(e.phone).toBeDefined();
    expect(validateCustomerForm({ ...emptyCustomerForm(), name: 'A', phone: '12' }).phone).toMatch(/tidak sah/);
  });
  it('validates optional IC and email only when filled', () => {
    const ok = { ...emptyCustomerForm(), name: 'A', phone: '0123456789' };
    expect(validateCustomerForm(ok)).toEqual({});
    expect(validateCustomerForm({ ...ok, icNumber: '123' }).icNumber).toBeDefined();
    expect(validateCustomerForm({ ...ok, email: 'x@' }).email).toBeDefined();
  });
  it('normalises values into repo input', () => {
    const input = formToInput({
      ...emptyCustomerForm('Walk-in'),
      name: '  Ahmad  ', phone: '012-345 6789', icNumber: '900101-14-5678', email: ' A@B.MY ',
      tags: 'Triton, panas, triton,', interestedVariantId: 'v1',
    });
    expect(input).toMatchObject({ name: 'Ahmad', phone: '60123456789', icNumber: '900101145678', email: 'a@b.my', tags: ['triton', 'panas'] });
    expect(input.interestedVariantId).toBeUndefined(); // variant without model is dropped
  });
  it('round-trips a customer to the form', () => {
    const c = { id: '1', name: 'Siti', phone: '60198765432', status: 'booking', source: 'Facebook', tags: ['a', 'b'], createdAt: 1, updatedAt: 1, statusChangedAt: 1 } as Customer;
    const f = customerToForm(c);
    expect(f.phone).toBe('0198765432');
    expect(formToInput(f)).toMatchObject({ name: 'Siti', phone: '60198765432', status: 'booking', tags: ['a', 'b'] });
  });
  it('detects duplicate phone numbers', () => {
    const list = [{ id: '1', phone: '60123456789' }] as Customer[];
    expect(findDuplicatePhone(list, '012-345 6789')?.id).toBe('1');
    expect(findDuplicatePhone(list, '012-345 6789', '1')).toBeUndefined();
  });
});
