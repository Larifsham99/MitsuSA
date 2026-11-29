import type { VehicleCondition } from '@/core/db/types';
import type { RateType } from '@/core/finance/loan';

export const RATE_TYPE_LABELS: Record<RateType, string> = { flat: 'Flat (HP)', reducing: 'Reducing balance' };
export const CONDITION_LABELS: Record<VehicleCondition | 'any', string> = { new: 'Baru', recond: 'Recond', used: 'Terpakai', any: 'Semua' };
