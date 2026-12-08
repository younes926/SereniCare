import { AlertCircle, Check, Edit2, Plus, Trash2, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { canLogMedications, canManageCare, type Medication } from '../types/database';

export const MedicationsPage: React.FC = () => {
  const { workspace, family, role, refreshWorkspace, navigate } = useApp();
  const seniors = workspace?.seniors || [];
  const medications = workspace?.medications || [];
  const logs = workspace?.medication_logs || [];

  const [tab, setTab] = useState<'schedule' | 'history'>('schedule');
  const [seniorFilter, setSeniorFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'taken' | 'missed'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [seniorId, setSeniorId] = useState('');
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [time, setTime] = useState('08:00');
  const [frequency, setFrequency] = useState('Tous les jours');
  const [notes, setNotes] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const seniorMap = new Map(seniors.map((s) => [s.id, `${s.first_name} ${s.last_name}`]));
  const medMap = new Map(medications.map((m) => [m.id, m]));

  const filteredMeds = useMemo(() => {
    if (seniorFilter === 'all') return medications;
    return medications.filter((m) => m.senior_id === seniorFilter);
  }, [medications, seniorFilter]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (seniorFilter !== 'all' && l.senior_id !== seniorFilter) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      return true;
    });
  }, [logs, seniorFilter, statusFilter]);

  const openCreate = () => {
    if (seniors.length === 0) {
      navigate('/seniors');
      return;
    }
    setEditingMed(null);
    setSeniorId(seniors[0].id);
    setName('');
    setDosage('');
    setTime('08:00');
    setFrequency('Tous les jours');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (m: Medication) => {
    setEditingMed(m);
    setSeniorId(m.senior_id);
    setName(m.name);
    setDosage(m.dosage);
    setTime(m.time);
    setFrequency(m.frequency);
    setNotes(m.notes || '');
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family) return;
    setSaving(true);
    setError(null);
    try {
      if (editingMed) {
        await careService.updateMedication(editingMed.id, {
          senior_id: seniorId,
          name,
          dosage,
          time,
          frequency,
          notes: notes || null,
        });
      } else {
        await careService.createMedication({
          family_id: family.id,
          senior_id: seniorId,
          name,
          dosage,
          time,
          frequency,
          notes: notes || null,
        });
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await careService.deleteMedication(id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleLog = async (med: Medication, status: 'taken' | 'missed') => {
    if (!family) return;
    setError(null);
    try {
      await careService.logMedication({
        family_id: family.id,
        medication_id: med.id,
        senior_id: med.senior_id,
        status,
        scheduled_date: today,
        medication_name: med.name,
      });
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation impossible.');
    }
  };

  return (
    <AppShell
      title="Médicaments"
      subtitle="Planification des traitements, validation des prises et historique complet."
      actions={
        canManageCare(role) ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter un médicament
          </button>
        ) : undefined
      }
    >
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter & Tabs Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('schedule')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'schedule' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Traitements ({filteredMeds.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Historique complet ({filteredLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={seniorFilter}
            onChange={(e) => setSeniorFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">Tous les seniors</option>
            {seniors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name} {s.last_name}
              </option>
            ))}
          </select>

          {tab === 'history' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'taken' | 'missed')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">Tous les statuts</option>
              <option value="taken">Pris</option>
              <option value="missed">Oubliés</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'schedule' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredMeds.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-500">Aucun traitement enregistré.</p>
              {canManageCare(role) && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter un traitement
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Heure</th>
                    <th className="px-4 py-3">Médicament</th>
                    <th className="px-4 py-3">Senior</th>
                    <th className="px-4 py-3">Fréquence</th>
                    <th className="px-4 py-3">Statut du jour</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMeds.map((med) => {
                    const todayLog = logs.find(
                      (l) => l.medication_id === med.id && l.scheduled_date === today
                    );
                    return (
                      <tr key={med.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#3B82F6] tabular-nums">
                          {med.time}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {med.name} <span className="text-xs text-slate-500 font-normal">· {med.dosage}</span>
                          </p>
                          {med.notes && <p className="text-xs text-slate-400 mt-0.5">{med.notes}</p>}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {seniorMap.get(med.senior_id) || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{med.frequency}</td>
                        <td className="px-4 py-3">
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
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleLog(med, 'taken')}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#16A34A] hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" /> Pris
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLog(med, 'missed')}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-100"
                              >
                                <X className="h-3 w-3" /> Oublié
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">En attente</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManageCare(role) && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(med)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Modifier"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(med.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                aria-label="Supprimer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredLogs.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">Aucun historique de prise enregistré.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date prévue</th>
                    <th className="px-4 py-3">Médicament</th>
                    <th className="px-4 py-3">Senior</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3">Heure de validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    const med = medMap.get(log.medication_id);
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                          {log.scheduled_date}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {med ? `${med.name} (${med.dosage})` : 'Traitement'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {seniorMap.get(log.senior_id) || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              log.status === 'taken' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {log.status === 'taken' ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Pris
                              </>
                            ) : (
                              <>
                                <X className="h-3.5 w-3.5" /> Oublié
                              </>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                          {log.taken_at ? new Date(log.taken_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingMed ? 'Modifier le traitement' : 'Ajouter un médicament'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Senior concerné</label>
                <select
                  required
                  value={seniorId}
                  onChange={(e) => setSeniorId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {seniors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Nom du médicament</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Doliprane"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Dosage</label>
                  <input
                    type="text"
                    required
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder="500 mg"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Heure de prise</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Fréquence</label>
                  <input
                    type="text"
                    required
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    placeholder="Matin et soir"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="À prendre au cours du repas..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
