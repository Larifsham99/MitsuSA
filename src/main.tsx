import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

// Customers open the public form link: render only that page (no database, no login, no service worker).
const isPublicForm = window.location.hash.startsWith('#/borang');
const Root = isPublicForm
  ? lazy(() => import('./features/customerForm/PublicFormPage').then((m) => ({ default: m.PublicFormPage })))
  : lazy(() => import('./app/App').then((m) => ({ default: m.App })));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<div className="min-h-dvh bg-navy-900" />}>
      <Root />
    </Suspense>
  </StrictMode>,
);
