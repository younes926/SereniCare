import { Loader2 } from 'lucide-react';
import React, { Suspense, lazy, useEffect } from 'react';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AppProvider, useApp } from './context/AppContext';
import { LandingPage } from './pages/LandingPage';

const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const SeniorsPage = lazy(() => import('./pages/SeniorsPage').then((m) => ({ default: m.SeniorsPage })));
const MedicationsPage = lazy(() => import('./pages/MedicationsPage').then((m) => ({ default: m.MedicationsPage })));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage').then((m) => ({ default: m.AppointmentsPage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })));
const FamilyPage = lazy(() => import('./pages/FamilyPage').then((m) => ({ default: m.FamilyPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage').then((m) => ({ default: m.SubscriptionPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

const PROTECTED_PATHS = new Set([
  '/dashboard',
  '/seniors',
  '/medications',
  '/appointments',
  '/documents',
  '/family',
  '/notifications',
  '/subscription',
  '/profile',
]);

const AUTH_ONLY_PATHS = new Set(['/login', '/register', '/forgot-password', '/reset-password']);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex items-center justify-center">
    <div className="flex items-center gap-2.5 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
      <span>Chargement de SereniCare...</span>
    </div>
  </div>
);

const AppRouter: React.FC = () => {
  const { currentPath, user, authLoading, navigate } = useApp();
  const cleanPath = currentPath.split('?')[0];

  useEffect(() => {
    if (authLoading) return;
    if (PROTECTED_PATHS.has(cleanPath) && !user) {
      navigate('/login', { replace: true });
      return;
    }
    if (AUTH_ONLY_PATHS.has(cleanPath) && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [authLoading, cleanPath, user, navigate]);

  if (authLoading && (PROTECTED_PATHS.has(cleanPath) || AUTH_ONLY_PATHS.has(cleanPath))) {
    return <RouteFallback />;
  }

  const renderRoute = () => {
    switch (cleanPath) {
      case '/':
        return <LandingPage />;
      case '/login':
        return user ? <DashboardPage /> : <LoginPage />;
      case '/register':
        return user ? <DashboardPage /> : <RegisterPage />;
      case '/forgot-password':
        return user ? <DashboardPage /> : <ForgotPasswordPage />;
      case '/reset-password':
        return user ? <DashboardPage /> : <ResetPasswordPage />;
      case '/dashboard':
        return user ? <DashboardPage /> : <LoginPage />;
      case '/seniors':
        return user ? <SeniorsPage /> : <LoginPage />;
      case '/medications':
        return user ? <MedicationsPage /> : <LoginPage />;
      case '/appointments':
        return user ? <AppointmentsPage /> : <LoginPage />;
      case '/documents':
        return user ? <DocumentsPage /> : <LoginPage />;
      case '/family':
        return user ? <FamilyPage /> : <LoginPage />;
      case '/notifications':
        return user ? <NotificationsPage /> : <LoginPage />;
      case '/subscription':
        return user ? <SubscriptionPage /> : <LoginPage />;
      case '/profile':
        return user ? <ProfilePage /> : <LoginPage />;
      default:
        return <LandingPage />;
    }
  };

  return <Suspense fallback={<RouteFallback />}>{renderRoute()}</Suspense>;
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
      <OfflineIndicator />
    </AppProvider>
  );
}
