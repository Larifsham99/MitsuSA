import { lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ConfirmProvider, LoadingState, ToastProvider } from '@/components/ui';
import { ConvertScreen, UnlockScreen, WelcomeScreen } from '@/features/security/LockScreen';
import { VaultProvider, useVault } from '@/features/security/VaultProvider';
import { useSettings } from '@/features/settings/useSettings';
import { AppShell } from './AppShell';
import { UpdatePrompt } from './UpdatePrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { SyncProvider } from '@/features/sync/SyncProvider';

// Route-level code splitting (all chunks are precached by the service worker, so offline still works).
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const SalesOrderPage = lazy(() => import('@/features/salesOrder/SalesOrderPage').then((m) => ({ default: m.SalesOrderPage })));
const CustomersPage = lazy(() => import('@/features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const CustomerFormPage = lazy(() => import('@/features/customers/CustomerFormPage').then((m) => ({ default: m.CustomerFormPage })));
const CustomerDetailPage = lazy(() => import('@/features/customers/CustomerDetailPage').then((m) => ({ default: m.CustomerDetailPage })));
const LoanPage = lazy(() => import('@/features/loan/LoanPage').then((m) => ({ default: m.LoanPage })));
const BanksPage = lazy(() => import('@/features/banks/BanksPage').then((m) => ({ default: m.BanksPage })));
const VehiclesPage = lazy(() => import('@/features/vehicles/VehiclesPage').then((m) => ({ default: m.VehiclesPage })));
const ModelDetailPage = lazy(() => import('@/features/vehicles/ModelDetailPage').then((m) => ({ default: m.ModelDetailPage })));
const FollowUpsPage = lazy(() => import('@/features/followups/FollowUpsPage').then((m) => ({ default: m.FollowUpsPage })));
const TemplatesPage = lazy(() => import('@/features/whatsapp/TemplatesPage').then((m) => ({ default: m.TemplatesPage })));
const MorePage = lazy(() => import('./MorePage').then((m) => ({ default: m.MorePage })));
const ApplicationsPage = lazy(() => import('@/features/applications/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage })));
const ApplicationDetailPage = lazy(() => import('@/features/applications/ApplicationDetailPage').then((m) => ({ default: m.ApplicationDetailPage })));
const CommissionsPage = lazy(() => import('@/features/commissions/CommissionsPage').then((m) => ({ default: m.CommissionsPage })));
const AnalyticsPage = lazy(() => import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const GuidePage = lazy(() => import('@/features/guide/GuidePage').then((m) => ({ default: m.GuidePage })));
const ImportFormPage = lazy(() => import('@/features/customerForm/ImportFormPage').then((m) => ({ default: m.ImportFormPage })));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function Gate() {
  const { status } = useVault();
  if (status === 'loading') return <div className="min-h-dvh bg-navy-900"><LoadingState /></div>;
  if (status === 'welcome') return <WelcomeScreen />;
  if (status === 'convert') return <ConvertScreen />;
  if (status === 'locked') return <UnlockScreen />;
  return (
    <SyncProvider>
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/new" element={<CustomerFormPage />} />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="customers/:id/edit" element={<CustomerFormPage />} />
          <Route path="customers/:id/vso" element={<SalesOrderPage />} />
          <Route path="customers/:id/vso/:orderId" element={<SalesOrderPage />} />
          <Route path="terima" element={<ImportFormPage />} />
          <Route path="followups" element={<FollowUpsPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="more" element={<MorePage />} />
          <Route path="guide" element={<GuidePage />} />
          <Route path="loan" element={<LoanPage />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="commissions" element={<CommissionsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="applications/:id" element={<ApplicationDetailPage />} />
          <Route path="banks" element={<BanksPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="vehicles/:modelId" element={<ModelDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
    </SyncProvider>
  );
}

export function App() {
  const settings = useSettings();
  return (
    <ErrorBoundary>
    <ToastProvider>
      <ConfirmProvider>
        <VaultProvider autoLockMinutes={settings.security.autoLockMinutes}>
          <Gate />
        </VaultProvider>
        {import.meta.env.PROD && <UpdatePrompt />}
      </ConfirmProvider>
    </ToastProvider>
    </ErrorBoundary>
  );
}
