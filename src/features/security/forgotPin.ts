import { db } from '@/core/db/db';
import { DriveTransport } from '@/core/sync/driveTransport';
import { SYNC_BASE_KEY, SYNC_ENABLED_KEY, decodeHeader } from '@/core/sync/engine';
import { getAccessToken } from '@/core/sync/googleAuth';
import { removePin } from '@/core/security/pinLock';

export async function canResetPinWithGoogle(): Promise<boolean> {
  return !!(await db.meta.get(SYNC_ENABLED_KEY))?.value && !!(await db.meta.get(SYNC_BASE_KEY));
}

/**
 * Forgotten PIN: the user proves they own this device's Google account by signing in; the Drive data must be
 * the same sync lineage as this device. Then the PIN lock is removed.
 */
export async function resetPinWithGoogle(clientId: string): Promise<void> {
  await getAccessToken(clientId, true);
  const raw = await new DriveTransport(() => getAccessToken(clientId, false)).getState();
  if (!raw) throw new Error('Tiada data MitsuSA dalam Google Drive akaun ini');
  const local = (await db.meta.get(SYNC_BASE_KEY))?.value as { syncId?: string } | undefined;
  if (!local?.syncId || decodeHeader(raw.bytes).header.syncId !== local.syncId) {
    throw new Error('Akaun Google ini bukan akaun yang digunakan untuk sync peranti ini');
  }
  await removePin();
}
