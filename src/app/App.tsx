import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ConfirmProvider, LoadingState, ToastProvider } from '@/components/ui';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { CustomerDetailPage } from '@/features/customers/CustomerDetailPage';
import { CustomerFormPage } from '@/features/customers/CustomerFormPage';
import { CustomersPage } from '@/features/customers/CustomersPage';
import { SetupScreen, UnlockScreen } from '@/features/security/LockScreen';
import { VaultProvider, useVault } from '@/features/security/VaultProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useSettings } from '@/features/settings/useSettings';
import { ModelDetailPage } from '@/features/vehicles/ModelDetailPage';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { AppShell } from './AppShell';
import { UpdatePrompt } from './UpdatePrompt';

function Gate() {
  const { status, pendingKey } = useVault();
  if (status === 'loading') return <div className="min-h-dvh bg-navy-900"><LoadingState /></div>;
  if (status === 'uninitialized' || pendingKey) return <SetupScreen />;
  if (status === 'locked') return <UnlockScreen />;
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/new" element={<CustomerFormPage />} />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="customers/:id/edit" element={<CustomerFormPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="vehicles/:modelId" element={<ModelDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export function App() {
  const settings = useSettings();
  return (
    <ToastProvider>
      <ConfirmProvider>
        <VaultProvider autoLockMinutes={settings.security.autoLockMinutes}>
          <Gate />
        </VaultProvider>
        {import.meta.env.PROD && <UpdatePrompt />}
      </ConfirmProvider>
    </ToastProvider>
  );
}
