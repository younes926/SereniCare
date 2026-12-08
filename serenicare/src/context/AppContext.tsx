import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { careService, setAuthToken, setOnUnauthorizedHandler, type WorkspaceData } from '../services/careService';
import {
  buildUpcomingLocalReminders,
  getBrowserNotificationPermission,
  getDueLocalReminders,
  loadReminderPrefs,
  markReminderFired,
  requestBrowserNotificationPermission,
  saveReminderPrefs,
  showNativeLocalNotification,
  type InAppReminderToast,
  type LocalReminderItem,
  type LocalReminderPrefs,
} from '../services/localReminders';
import type { Family, FamilyRole, Profile } from '../types/database';

interface NavigateOptions {
  replace?: boolean;
}

interface AppContextValue {
  currentPath: string;
  navigate: (to: string, options?: NavigateOptions) => void;
  user: Profile | null;
  family: Family | null;
  role: FamilyRole;
  workspace: WorkspaceData | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  isPremium: boolean;
  unreadNotifications: number;
  refreshWorkspace: () => Promise<void>;
  setSessionUser: (user: Profile, family: Family | null, role: FamilyRole) => Promise<void>;
  logout: () => Promise<void>;
  updateLocalProfile: (profile: Profile) => void;
  reminderPrefs: LocalReminderPrefs;
  updateReminderPrefs: (patch: Partial<LocalReminderPrefs>) => void;
  upcomingLocalReminders: LocalReminderItem[];
  activeReminderToasts: InAppReminderToast[];
  dismissReminderToast: (id: string) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendTestReminder: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname + window.location.search;
  });

  const [user, setUser] = useState<Profile | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [role, setRole] = useState<FamilyRole>('viewer');
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [reminderPrefs, setReminderPrefs] = useState<LocalReminderPrefs>(() => loadReminderPrefs());
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [activeReminderToasts, setActiveReminderToasts] = useState<InAppReminderToast[]>([]);
  const [reminderTick, setReminderTick] = useState(0);

  const navigate = useCallback((to: string, options?: NavigateOptions) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname + window.location.search !== to) {
      if (options?.replace) {
        window.history.replaceState({}, '', to);
      } else {
        window.history.pushState({}, '', to);
      }
    }
    setCurrentPath(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const cleanPath = currentPath.split('?')[0] || '/';
    const canonicalUrl = `${window.location.origin}${cleanPath === '/' ? '/' : cleanPath}`;
    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalUrl;

    let ogUrlEl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlEl) {
      ogUrlEl = document.createElement('meta');
      ogUrlEl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlEl);
    }
    ogUrlEl.content = canonicalUrl;

    const robotsEl = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (robotsEl) {
      robotsEl.content = cleanPath === '/' ? 'index, follow' : 'noindex, nofollow';
    }
  }, [currentPath]);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadWorkspace = useCallback(async (familyId: string) => {
    setWorkspaceLoading(true);
    try {
      const data = await careService.fetchWorkspace(familyId);
      setWorkspace(data);
      if (data.family) setFamily(data.family);
      setRole(data.role);
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!family?.id) return;
    await loadWorkspace(family.id);
  }, [family?.id, loadWorkspace]);

  const setSessionUser = useCallback(
    async (nextUser: Profile, nextFamily: Family | null, nextRole: FamilyRole) => {
      setUser(nextUser);
      setFamily(nextFamily);
      setRole(nextRole);
      if (nextFamily?.id) {
        await loadWorkspace(nextFamily.id);
      }
    },
    [loadWorkspace]
  );

  const logout = useCallback(async () => {
    await careService.logout();
    setUser(null);
    setFamily(null);
    setRole('viewer');
    setWorkspace(null);
    navigate('/login');
  }, [navigate]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setUser(null);
      setFamily(null);
      setRole('viewer');
      setWorkspace(null);
      navigate('/login');
    });
    return () => setOnUnauthorizedHandler(null);
  }, [navigate]);

  const updateLocalProfile = useCallback((profile: Profile) => {
    setUser(profile);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await careService.restoreSession();
        if (!active) return;
        setUser(session.user);
        setFamily(session.family);
        setRole(session.role);
        if (session.family?.id) {
          await loadWorkspace(session.family.id);
        }
      } catch {
        // User not logged in
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.access_token) {
        setAuthToken(session.access_token);
      } else if (event === 'SIGNED_OUT') {
        setAuthToken(null);
        setUser(null);
        setFamily(null);
        setRole('viewer');
        setWorkspace(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const updateReminderPrefs = useCallback((patch: Partial<LocalReminderPrefs>) => {
    setReminderPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReminderPrefs(next);
      return next;
    });
  }, []);

  const dismissReminderToast = useCallback((id: string) => {
    setActiveReminderToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotificationPermission(perm);
    return perm;
  }, []);

  const sendTestReminder = useCallback(async () => {
    const toast: InAppReminderToast = {
      id: `test-${Date.now()}`,
      kind: 'test',
      title: 'Rappel local SereniCare actif',
      body: 'Les alertes pour vos médicaments et rendez-vous s’afficheront ici.',
      targetPath: '/notifications',
      createdAt: Date.now(),
    };
    setActiveReminderToasts((prev) => [toast, ...prev.slice(0, 3)]);
    await showNativeLocalNotification({
      title: toast.title,
      body: toast.body,
      tag: 'serenicare-test-reminder',
      targetPath: '/notifications',
    });
  }, []);

  const upcomingLocalReminders = useMemo(() => {
    if (!workspace) return [];
    void reminderTick;
    return buildUpcomingLocalReminders({
      seniors: workspace.seniors,
      medications: workspace.medications,
      medicationLogs: workspace.medication_logs,
      appointments: workspace.appointments,
      prefs: reminderPrefs,
    });
  }, [workspace, reminderPrefs, reminderTick]);

  useEffect(() => {
    if (!user || !workspace || !reminderPrefs.enabled) return;

    const evaluate = async () => {
      const candidates = buildUpcomingLocalReminders({
        seniors: workspace.seniors,
        medications: workspace.medications,
        medicationLogs: workspace.medication_logs,
        appointments: workspace.appointments,
        prefs: reminderPrefs,
      });
      const due = getDueLocalReminders(candidates);
      if (due.length === 0) return;

      for (const item of due) {
        markReminderFired(item.key);
        setActiveReminderToasts((prev) => {
          if (prev.some((t) => t.id === item.key)) return prev;
          return [
            {
              id: item.key,
              kind: item.kind,
              title: item.title,
              body: item.body,
              targetPath: item.targetPath,
              createdAt: Date.now(),
            },
            ...prev.slice(0, 3),
          ];
        });
        void showNativeLocalNotification({
          title: item.title,
          body: item.body,
          tag: item.key,
          targetPath: item.targetPath,
        });
      }
      setReminderTick((n) => n + 1);
    };

    void evaluate();
    const intervalId = window.setInterval(() => {
      void evaluate();
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, [user, workspace, reminderPrefs]);

  const isPremium = useMemo(() => {
    return workspace?.subscription?.plan === 'premium' && workspace?.subscription?.status === 'active';
  }, [workspace?.subscription]);

  const unreadNotifications = useMemo(() => {
    return (workspace?.notifications || []).filter((n) => !n.read).length;
  }, [workspace?.notifications]);

  return (
    <AppContext.Provider
      value={{
        currentPath,
        navigate,
        user,
        family,
        role,
        workspace,
        authLoading,
        workspaceLoading,
        isPremium,
        unreadNotifications,
        refreshWorkspace,
        setSessionUser,
        logout,
        updateLocalProfile,
        reminderPrefs,
        updateReminderPrefs,
        upcomingLocalReminders,
        activeReminderToasts,
        dismissReminderToast,
        notificationPermission,
        requestNotificationPermission,
        sendTestReminder,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider');
  return ctx;
}
