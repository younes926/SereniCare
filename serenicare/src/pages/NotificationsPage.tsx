import { Bell, BellRing, Calendar, CheckCheck, Clock, Pill } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import type { NotificationType } from '../types/database';

const NOTIFICATION_TYPES: NotificationType[] = ['médicament', 'rendez-vous', 'invitation', 'abonnement'];

export const NotificationsPage: React.FC = () => {
  const {
    workspace,
    family,
    unreadNotifications,
    refreshWorkspace,
    navigate,
    reminderPrefs,
    updateReminderPrefs,
    upcomingLocalReminders,
    notificationPermission,
    requestNotificationPermission,
    sendTestReminder,
  } = useApp();
  const notifications = workspace?.notifications || [];
  const [filter, setFilter] = useState<'all' | NotificationType>('all');
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  const handleMarkOne = async (id: string) => {
    setError(null);
    try {
      await careService.markNotificationRead(id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de mettre à jour la notification.');
    }
  };

  const handleMarkAll = async () => {
    if (!family) return;
    setError(null);
    try {
      await careService.markAllNotificationsRead(family.id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de marquer les notifications comme lues.');
    }
  };

  return (
    <AppShell
      title="Centre de notifications"
      subtitle="Rappels locaux sur cet appareil, alertes médicaments, rendez-vous et activité familiale."
      actions={
        unreadNotifications > 0 ? (
          <button
            type="button"
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Tout marquer comme lu
          </button>
        ) : undefined
      }
    >
      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Local Reminder Preferences & Schedule */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#3B82F6]" />
              Rappels locaux sur cet appareil
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Recevez un rappel automatique avant chaque prise de médicament et chaque rendez-vous médical.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => updateReminderPrefs({ enabled: !reminderPrefs.enabled })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                reminderPrefs.enabled
                  ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {reminderPrefs.enabled ? 'Rappels activés' : 'Rappels en pause'}
            </button>
            <button
              type="button"
              onClick={() => void sendTestReminder()}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Tester un rappel
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="med-lead" className="block text-xs font-medium text-slate-700">
              Délai rappel médicaments
            </label>
            <select
              id="med-lead"
              value={reminderPrefs.medLeadMinutes}
              onChange={(e) => updateReminderPrefs({ medLeadMinutes: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#3B82F6] focus:outline-none"
            >
              <option value={0}>À l’heure exacte</option>
              <option value={10}>10 minutes avant</option>
              <option value={15}>15 minutes avant</option>
              <option value={30}>30 minutes avant</option>
            </select>
          </div>

          <div>
            <label htmlFor="appt-lead" className="block text-xs font-medium text-slate-700">
              Délai rappel rendez-vous
            </label>
            <select
              id="appt-lead"
              value={reminderPrefs.apptLeadMinutes}
              onChange={(e) => updateReminderPrefs({ apptLeadMinutes: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#3B82F6] focus:outline-none"
            >
              <option value={15}>15 minutes avant</option>
              <option value={30}>30 minutes avant</option>
              <option value={60}>1 heure avant</option>
              <option value={120}>2 heures avant</option>
              <option value={1440}>24 heures avant</option>
            </select>
          </div>

          <div className="flex flex-col justify-end">
            {notificationPermission === 'granted' ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#16A34A]">
                Notifications navigateur autorisées
              </div>
            ) : notificationPermission === 'denied' ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Notifications navigateur bloquées (autorisez-les dans les réglages du navigateur ; les alertes intégrées restent actives).
              </div>
            ) : notificationPermission === 'unsupported' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Alertes intégrées actives dans l’application.
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void requestNotificationPermission()}
                className="w-full rounded-lg bg-[#3B82F6] px-3 py-2 text-xs font-medium text-white hover:bg-blue-600 transition-colors"
              >
                Autoriser les notifications navigateur
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-700 mb-2.5 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Prochains rappels programmés ({upcomingLocalReminders.length})
          </p>
          {upcomingLocalReminders.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aucun rappel à venir dans les prochaines 48 heures. Ajoutez un médicament ou un rendez-vous planifié.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingLocalReminders.slice(0, 5).map((item) => (
                <div key={item.key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.kind === 'medication' ? (
                      <Pill className="h-4 w-4 text-[#3B82F6] shrink-0 mt-0.5" />
                    ) : (
                      <Calendar className="h-4 w-4 text-[#3B82F6] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{item.title}</p>
                      <p className="text-slate-500 truncate">
                        {item.timeLabel} <span aria-hidden="true">·</span> Rappel à{' '}
                        <span className="font-mono tabular-nums">
                          {new Date(item.remindAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(item.targetPath)}
                    className="shrink-0 text-xs font-medium text-[#3B82F6] hover:underline"
                  >
                    {item.fired ? 'Rappel envoyé' : 'Voir'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="mb-6 flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Toutes ({notifications.length})
        </button>
        {NOTIFICATION_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilter(t)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
              filter === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm text-slate-500">Aucune notification dans cette catégorie.</p>
          </div>
        ) : (
          filtered.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.read ? 'bg-blue-50/30' : ''
              }`}
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="capitalize font-medium text-[#3B82F6]">{n.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(n.created_at).toLocaleString('fr-FR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                  {!n.read && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-900">Non lu</span>
                    </>
                  )}
                </div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">{n.title}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => handleMarkOne(n.id)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Marquer lu
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
};
