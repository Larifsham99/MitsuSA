import { useState } from 'react';
import { useToast } from '@/components/ui';
import { useKey } from '@/features/security/VaultProvider';
import { useSettings } from '@/features/settings/useSettings';
import { deliverFile, generateQuotation, type GenerateArgs } from './quotationService';

/** Generates a quotation PDF and downloads it (or opens the share sheet). */
export function useQuotation() {
  const key = useKey();
  const settings = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (args: Omit<GenerateArgs, 'key' | 'settings'>, prefer: 'download' | 'share' = 'download') => {
    setBusy(true);
    try {
      const file = await generateQuotation({ ...args, key, settings });
      await deliverFile(file, prefer);
      toast.success(`${file.name} dijana`);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // user closed share sheet
      toast.error(e instanceof Error ? e.message : 'Gagal menjana PDF');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run, profileIncomplete: !settings.profile.name };
}
