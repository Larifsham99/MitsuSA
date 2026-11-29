import { Car, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, useToast } from '@/components/ui';
import { useKey } from '@/features/security/VaultProvider';
import { createDemoCustomer, loadSampleCatalog } from './sampleData';

export function LoadCatalogButton({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={variant} loading={busy} icon={<Car className="size-4" />} onClick={async () => {
      setBusy(true);
      try {
        const r = await loadSampleCatalog();
        const parts = [r.modelsAdded && `${r.modelsAdded} model`, r.variantsAdded && `${r.variantsAdded} varian ditambah`, r.variantsUpdated && `${r.variantsUpdated} varian dilengkapkan`].filter(Boolean);
        toast.success(parts.length ? parts.join(', ') : 'Katalog contoh sudah ada');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Gagal');
      } finally {
        setBusy(false);
      }
    }}>
      Muat katalog Xforce, Xpander & Triton
    </Button>
  );
}

export function DemoCustomerButton({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  const key = useKey();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={variant} loading={busy} icon={<UserPlus className="size-4" />} onClick={async () => {
      setBusy(true);
      try {
        const id = await createDemoCustomer(key);
        toast.success('Pelanggan demo ditambah');
        navigate(`/customers/${id}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Gagal');
      } finally {
        setBusy(false);
      }
    }}>
      Tambah pelanggan demo
    </Button>
  );
}
