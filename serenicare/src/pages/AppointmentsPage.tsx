import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit2,
  List,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { canManageCare, type Appointment, type AppointmentStatus } from '../types/database';

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Planifié',
  completed: 'Terminé',
  cancelled: 'Annulé',
};

const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export const AppointmentsPage: React.FC = () => {
  const { workspace, family, role, refreshWorkspace, navigate } = useApp();
  const seniors = workspace?.seniors || [];
  const appointments = workspace?.appointments || [];

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [seniorFilter, setSeniorFilter] = useState('all');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [seniorId, setSeniorId] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<AppointmentStatus>('scheduled');
  const [notes, setNotes] = useState('');

  const seniorMap = new Map(seniors.map((s) => [s.id, `${s.first_name} ${s.last_name}`]));

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((a) => (seniorFilter === 'all' ? true : a.senior_id === seniorFilter))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, seniorFilter]);

  const calendarDays = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ dateStr: `${year}-${mStr}-${dStr}`, dayNum: d });
    }
    while (cells.length % 7 !== 0) cells.push({ dateStr: null, dayNum: null });
    return cells;
  }, [cursorDate]);

  const openCreate = (presetDate?: string) => {
    if (seniors.length === 0) {
      navigate('/seniors');
      return;
    }
    setEditingAppt(null);
    setSeniorId(seniors[0].id);
    setTitle('');
    setDate(presetDate || new Date().toISOString().slice(0, 10));
    setTime('10:00');
    setLocation('');
    setStatus('scheduled');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (appt: Appointment) => {
    setEditingAppt(appt);
    setSeniorId(appt.senior_id);
    setTitle(appt.title);
    setDate(appt.date);
    setTime(appt.time);
    setLocation(appt.location || '');
    setStatus(appt.status);
    setNotes(appt.notes || '');
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family) return;
    setSaving(true);
    setError(null);
    try {
      if (editingAppt) {
        await careService.updateAppointment(editingAppt.id, {
          senior_id: seniorId,
          title,
          date,
          time,
          location: location || null,
          status,
          notes: notes || null,
        });
      } else {
        await careService.createAppointment({
          family_id: family.id,
          senior_id: seniorId,
          title,
          date,
          time,
          location: location || null,
          status,
          notes: notes || null,
        });
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await careService.deleteAppointment(id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  return (
    <AppShell
      title="Rendez-vous médicaux"
      subtitle="Consultations, examens et suivis planifiés en vue calendrier ou liste."
      actions={
        canManageCare(role) ? (
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouveau rendez-vous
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

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'calendar' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Vue calendrier
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Vue liste
          </button>
        </div>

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
      </div>

      {viewMode === 'calendar' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {MONTH_NAMES[cursorDate.getMonth()]} {cursorDate.getFullYear()}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() - 1, 1))
                }
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Mois précédent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCursorDate(new Date())}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Aujourd’hui
              </button>
              <button
                type="button"
                onClick={() =>
                  setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 1))
                }
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Mois suivant"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-medium text-slate-500 py-2">
            {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {calendarDays.map((cell, idx) => {
              if (!cell.dateStr) {
                return <div key={idx} className="min-h-[92px] sm:min-h-[110px] bg-slate-50/40" />;
              }
              const dayEvents = filteredAppointments.filter((a) => a.date === cell.dateStr);
              const isToday = cell.dateStr === new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={cell.dateStr}
                  className="min-h-[92px] sm:min-h-[110px] p-2 flex flex-col justify-between hover:bg-slate-50/70"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday ? 'font-bold text-[#3B82F6]' : 'text-slate-600'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {canManageCare(role) && (
                      <button
                        type="button"
                        onClick={() => openCreate(cell.dateStr!)}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        title="Ajouter ce jour"
                        aria-label={`Ajouter un rendez-vous le ${cell.dateStr}`}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => (canManageCare(role) ? openEdit(ev) : undefined)}
                        className={`w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium ${
                          ev.status === 'cancelled'
                            ? 'bg-red-50 text-[#DC2626]'
                            : ev.status === 'completed'
                              ? 'bg-emerald-50 text-[#16A34A]'
                              : 'bg-blue-50 text-[#3B82F6]'
                        }`}
                      >
                        <span className="font-mono">{ev.time}</span> {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && (
                      <p className="text-[10px] text-slate-400 px-1">+{dayEvents.length - 3} autres</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredAppointments.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-500">Aucun rendez-vous planifié.</p>
              {canManageCare(role) && (
                <button
                  type="button"
                  onClick={() => openCreate()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Planifier un rendez-vous
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date & heure</th>
                    <th className="px-4 py-3">Rendez-vous</th>
                    <th className="px-4 py-3">Senior</th>
                    <th className="px-4 py-3">Lieu</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAppointments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {a.date} · {a.time}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{a.title}</p>
                        {a.notes && <p className="text-xs text-slate-400 mt-0.5">{a.notes}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{seniorMap.get(a.senior_id) || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {a.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-slate-400" />
                            {a.location}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span
                          className={
                            a.status === 'completed'
                              ? 'text-[#16A34A]'
                              : a.status === 'cancelled'
                                ? 'text-[#DC2626]'
                                : 'text-[#3B82F6]'
                          }
                        >
                          {STATUS_LABELS[a.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManageCare(role) && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(a)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              aria-label="Modifier"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(a.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                              aria-label="Supprimer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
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
                {editingAppt ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}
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
              <div>
                <label className="block text-xs font-medium text-slate-700">Titre du rendez-vous</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Cardiologue — Dr. Bernard"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Heure</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Lieu / Cabinet</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Clinique Saint-Jean"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Statut</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="scheduled">Planifié</option>
                    <option value="completed">Terminé</option>
                    <option value="cancelled">Annulé</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Apporter les derniers bilans sanguins..."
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
