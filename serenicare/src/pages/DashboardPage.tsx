import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  HeartHandshake,
  Pill,
  Plus,
  Users,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { AdSenseUnit } from '../components/AdSenseUnit';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { canLogMedications, canManageCare } from '../types/database';

export const DashboardPage: React.FC = () => {
  const { workspace, workspaceLoading, family, role, navigate, refreshWorkspace, isPremium } = useApp();
  const [busyMedId, setBusyMedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const seniors = workspace?.seniors || [];
  const medications = workspace?.medications || [];
  const logs = workspace?.medication_logs || [];
  const appointments = workspace?.appointments || [];
  const members = workspace?.members || [];
  const activities = workspace?.activities || [];

  const today = new Date().toISOString().slice(0, 10);

  const seniorMap = new Map(seniors.map((s) => [s.id, `${s.first_name} ${s.last_name}`]));

  const upcomingAppointments = appointments
    .filter((a) => a.status === 'scheduled' && a.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 5);

  const todayLogsMap = new Map(
    logs.filter((l) => l.scheduled_date === today).map((l) => [l.medication_id, l])
  );

  const missedRecentLogs = logs.filter((l) => l.status === 'missed').slice(0, 4);
  const seniorsWithAllergies = seniors.filter((s) => Boolean(s.allergies && s.allergies.trim()));

  const handleQuickLog = async (medId: string, seniorId: string, name: string, status: 'taken' | 'missed') => {
    if (!family) return;
    setBusyMedId(medId);
    setFeedback(null);
    try {
      await careService.logMedication({
        family_id: family.id,
        medication_id: medId,
        senior_id: seniorId,
        status,
        scheduled_date: today,
        medication_name: name,
      });
      await refreshWorkspace();
      setFeedback(
        status === 'taken'
          ? `${name} validé comme pris aujourd’hui.`
          : `${name} signalé comme oublié. Une alerte a été créée.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement de la prise.');
    } finally {
      setBusyMedId(null);
    }
  };

  return (
    <AppShell
      title="Tableau de bord"
      subtitle="Vue d’ensemble quotidienne de votre espace familial."
      actions={
        canManageCare(role) ? (
          <button
            type="button"
            onClick={() => navigate('/seniors')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter un senior
          </button>
        ) : undefined
      }
    >
      {feedback && (
        <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-800">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Seniors suivis', value: seniors.length, icon: HeartHandshake, path: '/seniors' },
          { label: 'Médicaments actifs', value: medications.length, icon: Pill, path: '/medications' },
          { label: 'Rendez-vous planifiés', value: upcomingAppointments.length, icon: Calendar, path: '/appointments' },
          { label: 'Membres aidants', value: members.length, icon: Users, path: '/family' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.path)}
              className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <Icon className="h-4 w-4 text-[#3B82F6]" />
              </div>
              {workspaceLoading ? (
                <div className="mt-3 h-8 w-12 rounded bg-slate-100 animate-pulse" />
              ) : (
                <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums">
                  {kpi.value}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* Onboarding Empty State */}
      {!workspaceLoading && seniors.length === 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Démarrez le suivi de votre proche
          </h2>
          <p className="mt-2 text-sm text-slate-500 max-w-lg mx-auto">
            Ajoutez la fiche d’un premier senior pour enregistrer ses médicaments, ses rendez-vous médicaux, ses
            documents et ses contacts d’urgence.
          </p>
          {canManageCare(role) && (
            <button
              type="button"
              onClick={() => navigate('/seniors')}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-600"
            >
              <Plus className="h-4 w-4" />
              Créer une fiche senior
            </button>
          )}
        </div>
      )}

      {/* Main 2-column grid */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Prochains médicaments */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Prochains médicaments</h2>
              <p className="text-xs text-slate-500">Suivi des prises pour aujourd’hui ({today})</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/medications')}
              className="text-xs font-medium text-[#3B82F6] hover:underline whitespace-nowrap"
            >
              Tout voir
            </button>
          </div>

          {medications.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Aucun traitement enregistré pour le moment.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {medications.slice(0, 6).map((med) => {
                const todayLog = todayLogsMap.get(med.id);
                return (
                  <div key={med.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                        <span className="font-mono text-xs font-semibold text-[#3B82F6] tabular-nums">{med.time}</span>
                        <span className="truncate">{med.name}</span>
                        <span className="text-xs font-normal text-slate-500">{med.dosage}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {seniorMap.get(med.senior_id) || 'Senior'} <span aria-hidden="true">·</span> {med.frequency}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {todayLog ? (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            todayLog.status === 'taken' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {todayLog.status === 'taken' ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Pris
                            </>
                          ) : (
                            <>
                              <X className="h-3.5 w-3.5" /> Oublié
                            </>
                          )}
                        </span>
                      ) : canLogMedications(role) ? (
                        <>
                          <button
                            type="button"
                            disabled={busyMedId === med.id}
                            onClick={() => handleQuickLog(med.id, med.senior_id, med.name, 'taken')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#16A34A] hover:bg-emerald-100"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Pris
                          </button>
                          <button
                            type="button"
                            disabled={busyMedId === med.id}
                            onClick={() => handleQuickLog(med.id, med.senior_id, med.name, 'missed')}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-100"
                          >
                            <X className="h-3.5 w-3.5" />
                            Oublié
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">En attente</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Alertes importantes */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">Alertes importantes</h2>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>

          <div className="mt-4 space-y-3">
            {missedRecentLogs.map((log) => {
              const med = medications.find((m) => m.id === log.medication_id);
              return (
                <div key={log.id} className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
                  <p className="font-semibold">Prise oubliée · {log.scheduled_date}</p>
                  <p className="mt-0.5 text-red-700">
                    {med?.name || 'Traitement'} pour {seniorMap.get(log.senior_id) || 'le senior'}
                  </p>
                </div>
              );
            })}

            {seniorsWithAllergies.map((s) => (
              <div key={s.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  Allergie signalée · {s.first_name} {s.last_name}
                </p>
                <p className="mt-0.5 text-amber-800">{s.allergies}</p>
              </div>
            ))}

            {!isPremium && seniors.length >= 1 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">Quota du plan Gratuit atteint (1/1 senior)</p>
                <p className="mt-0.5 text-slate-600">
                  Passez à Premium pour suivre d’autres membres âgés et exporter les fiches PDF.
                </p>
              </div>
            )}

            {missedRecentLogs.length === 0 && seniorsWithAllergies.length === 0 && (isPremium || seniors.length === 0) && (
              <p className="py-6 text-center text-sm text-slate-500">Aucune alerte active actuellement.</p>
            )}
          </div>
        </section>

        {/* Rendez-vous à venir */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">Rendez-vous à venir</h2>
            <button
              type="button"
              onClick={() => navigate('/appointments')}
              className="text-xs font-medium text-[#3B82F6] hover:underline"
            >
              Calendrier
            </button>
          </div>

          {upcomingAppointments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Aucun rendez-vous à venir.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingAppointments.map((appt) => (
                <div key={appt.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{appt.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {seniorMap.get(appt.senior_id) || 'Senior'}
                      {appt.location ? ` · ${appt.location}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs text-slate-600 tabular-nums">
                    <p>{appt.date}</p>
                    <p className="text-slate-400">{appt.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Activités récentes */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">Activités récentes</h2>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>

          {activities.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Aucune activité enregistrée.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <p className="text-slate-700">{act.message}</p>
                  <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                    {new Date(act.created_at).toLocaleDateString('fr-FR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {!isPremium && <AdSenseUnit placement="dashboard" className="mt-6" />}
    </AppShell>
  );
};
