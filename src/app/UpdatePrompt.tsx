import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useToast } from '@/components/ui';

/** Shows a persistent toast when a new app version is ready, so the SW never silently serves stale code. */
export function UpdatePrompt() {
  const toast = useToast();
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (needRefresh) {
      toast.show({ kind: 'info', message: 'Versi baharu MitsuSA tersedia.', persistent: true, action: { label: 'Muat semula', onClick: () => updateServiceWorker(true) } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needRefresh]);

  useEffect(() => {
    if (offlineReady) {
      toast.show({ kind: 'success', message: 'MitsuSA sedia digunakan secara offline.' });
      setOfflineReady(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineReady]);

  return null;
}
