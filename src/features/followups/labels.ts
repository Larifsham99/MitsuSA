import { Car, MessageCircle, MoreHorizontal, Phone, Users, type LucideIcon } from 'lucide-react';
import type { FollowUpType } from '@/core/db/types';

export const FOLLOW_UP_TYPE_LABELS: Record<FollowUpType, string> = {
  call: 'Panggilan',
  whatsapp: 'WhatsApp',
  meeting: 'Pertemuan',
  test_drive: 'Test drive',
  other: 'Lain-lain',
};

export const FOLLOW_UP_TYPE_ICONS: Record<FollowUpType, LucideIcon> = {
  call: Phone,
  whatsapp: MessageCircle,
  meeting: Users,
  test_drive: Car,
  other: MoreHorizontal,
};
