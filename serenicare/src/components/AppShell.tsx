import {
  Bell,
  Calendar,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  UserCircle,
  Users,
  HeartHandshake,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS } from '../types/database';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const AppShell: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, children }) => {
  const {
    currentPath,
    navigate,
    user,
    family,
    role,
    isPremium,
    unreadNotifications,
    logout,
    activeReminderToasts,
    dismissReminderToast,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cleanPath = currentPath.split('?')[0];

  const navItems: NavItem[] = [
    { path: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { path: '/seniors', label: 'Seniors', icon: HeartHandshake },
    { path: '/medications', label: 'Médicaments', icon: Pill },
    { path: '/appointments', label: 'Rendez-vous', icon: Calendar },
    { path: '/documents', label: 'Documents', icon: FileText },
    { path: '/family', label: 'Famille', icon: Users },
    { path: '/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { path: '/subscription', label: 'Abonnement', icon: CreditCard },
    { path: '/profile', label: 'Profil', icon: UserCircle },
  ];

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNav('/dashboard')}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap"
          >
            SereniCare
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Fermer le menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 px-2 pb-4 border-b border-slate-100">
          <p className="text-xs font-medium text-slate-500 truncate">{family?.name || 'Espace familial'}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {ROLE_LABELS[role]} <span aria-hidden="true">·</span> {isPremium ? 'Premium' : 'Gratuit'}
          </p>
        </div>

        <nav className="mt-4 space-y-1" aria-label="Navigation principale">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = cleanPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-[#3B82F6]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#3B82F6]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-xs font-semibold text-[#3B82F6] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-100">
        {!isPremium && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-900">Formule Gratuite</p>
            <p className="mt-1 text-xs text-slate-500">
              Passez à Premium (4,99 €/mois) pour débloquer l’export PDF et les seniors illimités.
            </p>
            <button
              type="button"
              onClick={() => handleNav('/subscription')}
              className="mt-2.5 w-full rounded-md bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600 transition-colors"
            >
              Passer Premium
            </button>
          </div>
        )}

        <div className="flex items-center justify-between px-2 py-1">
          <button
            type="button"
            onClick={() => handleNav('/profile')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.full_name}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#3B82F6] shrink-0">
                {(user?.full_name || user?.email || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">{user?.full_name || 'Aidant'}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={logout}
            title="Déconnexion"
            aria-label="Déconnexion"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Ouvrir le menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{family?.name || 'SereniCare'}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-slate-600 truncate">{title}</span>
                </div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton />
              </div>
              {actions}
            </div>
          </div>
          {subtitle && <p className="mt-1 text-xs sm:text-sm text-slate-500">{subtitle}</p>}
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {activeReminderToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] space-y-2.5"
        >
          {activeReminderToasts.map((toast) => (
            <div
              key={toast.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#3B82F6]">
                  {toast.kind === 'appointment' ? (
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                  ) : toast.kind === 'medication' ? (
                    <Pill className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Bell className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {toast.kind === 'appointment'
                      ? 'Rappel rendez-vous'
                      : toast.kind === 'medication'
                        ? 'Rappel médicament'
                        : 'Rappel SereniCare'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissReminderToast(toast.id)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Fermer le rappel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">{toast.title}</p>
              <p className="mt-0.5 text-xs text-slate-600">{toast.body}</p>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    dismissReminderToast(toast.id);
                    navigate(toast.targetPath);
                  }}
                  className="rounded-md bg-[#3B82F6] px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-600"
                >
                  Voir
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
