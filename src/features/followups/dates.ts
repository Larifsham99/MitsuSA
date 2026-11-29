import { startOfDay } from '@/core/format';

const DAY = 86_400_000;

/** Quick-pick due dates (local, at 9:00 so they sort sensibly within the day). */
export function quickDate(daysFromToday: number, now = Date.now()): number {
  const d = new Date(startOfDay(now) + daysFromToday * DAY);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

export const QUICK_PICKS = [
  { label: 'Hari ini', days: 0 },
  { label: 'Esok', days: 1 },
  { label: '3 hari', days: 3 },
  { label: '1 minggu', days: 7 },
  { label: '2 minggu', days: 14 },
] as const;

export type FollowUpBucket = 'overdue' | 'today' | 'upcoming';

export function bucketOf(dueAt: number, now = Date.now()): FollowUpBucket {
  const sod = startOfDay(now);
  if (dueAt < sod) return 'overdue';
  if (dueAt < sod + DAY) return 'today';
  return 'upcoming';
}
