import {
  AlertCircle,
  Download,
  Edit2,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import {
  canManageCare,
  FREE_PLAN_LIMITS,
  type EmergencyContact,
  type Senior,
} from '../types/database';
import { exportSeniorPdf } from '../utils/pdfExport';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const SeniorsPage: React.FC = () => {
  const { workspace, family, role, isPremium, refreshWorkspace, navigate } = useApp();
  const seniors = workspace?.seniors || [];
  const contacts = workspace?.emergency_contacts || [];
  const medications = workspace?.medications || [];
  const appointments = workspace?.appointments || [];

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSenior, setEditingSenior] = useState<Senior | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Senior form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [bloodType, setBloodType] = useState('');
  const [allergies, setAllergies] = useState('');
  const [medicalInfo, setMedicalInfo] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Emergency contact form
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [cName, setCName] = useState('');
  const [cRelationship, setCRelationship] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');

  const filteredSeniors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return seniors;
    return seniors.filter((s) => `${s.first_name} ${s.last_name}`.toLowerCase().includes(q));
  }, [seniors, search]);

  const activeSenior = useMemo(() => {
    if (selectedId) {
      const found = seniors.find((s) => s.id === selectedId);
      if (found) return found;
    }
    return filteredSeniors[0] || null;
  }, [selectedId, seniors, filteredSeniors]);

  const activeContacts = useMemo(
    () => (activeSenior ? contacts.filter((c) => c.senior_id === activeSenior.id) : []),
    [contacts, activeSenior]
  );

  const canAddMoreSeniors = isPremium || seniors.length < FREE_PLAN_LIMITS.seniors;

  const openCreateModal = () => {
    setEditingSenior(null);
    setFirstName('');
    setLastName('');
    setBirthDate('');
    setBloodType('');
    setAllergies('');
    setMedicalInfo('');
    setPhotoUrl('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (senior: Senior) => {
    setEditingSenior(senior);
    setFirstName(senior.first_name);
    setLastName(senior.last_name);
    setBirthDate(senior.birth_date || '');
    setBloodType(senior.blood_type || '');
    setAllergies(senior.allergies || '');
    setMedicalInfo(senior.medical_info || '');
    setPhotoUrl(senior.photo_url || '');
    setError(null);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const uploaded = await careService.uploadFile(file, 'avatars');
      setPhotoUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveSenior = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family) return;
    setSaving(true);
    setError(null);
    try {
      if (editingSenior) {
        await careService.updateSenior(editingSenior.id, {
          first_name: firstName,
          last_name: lastName,
          birth_date: birthDate || null,
          blood_type: bloodType || null,
          allergies: allergies || null,
          medical_info: medicalInfo || null,
          photo_url: photoUrl || null,
        });
      } else {
        const created = await careService.createSenior({
          family_id: family.id,
          first_name: firstName,
          last_name: lastName,
          birth_date: birthDate || null,
          blood_type: bloodType || null,
          allergies: allergies || null,
          medical_info: medicalInfo || null,
          photo_url: photoUrl || null,
        });
        setSelectedId(created.id);
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSenior = async (senior: Senior) => {
    setError(null);
    try {
      await careService.deleteSenior(senior.id);
      if (selectedId === senior.id) setSelectedId(null);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const openNewContact = () => {
    setEditingContact(null);
    setCName('');
    setCRelationship('');
    setCPhone('');
    setCEmail('');
    setContactModalOpen(true);
  };

  const openEditContact = (c: EmergencyContact) => {
    setEditingContact(c);
    setCName(c.name);
    setCRelationship(c.relationship);
    setCPhone(c.phone);
    setCEmail(c.email || '');
    setContactModalOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSenior) return;
    setSaving(true);
    setError(null);
    try {
      if (editingContact) {
        await careService.updateEmergencyContact(editingContact.id, {
          name: cName,
          relationship: cRelationship,
          phone: cPhone,
          email: cEmail || null,
        });
      } else {
        await careService.createEmergencyContact({
          senior_id: activeSenior.id,
          name: cName,
          relationship: cRelationship,
          phone: cPhone,
          email: cEmail || null,
        });
      }
      await refreshWorkspace();
      setContactModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContact = async (id: string) => {
    try {
      await careService.deleteEmergencyContact(id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  return (
    <AppShell
      title="Seniors & Contacts d’urgence"
      subtitle="Dossiers médicaux, allergies, groupe sanguin et numéros d’urgence."
      actions={
        canManageCare(role) ? (
          canAddMoreSeniors ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter un senior
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B82F6] bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#3B82F6] hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              Limite atteinte (1/1) · Passer Premium
            </button>
          )
        ) : undefined
      }
    >
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Liste seniors */}
        <div className="lg:col-span-4 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un senior..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            {filteredSeniors.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">Aucun senior trouvé.</div>
            ) : (
              filteredSeniors.map((s) => {
                const selected = activeSenior?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`flex w-full items-center gap-3 p-4 text-left transition-colors ${
                      selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    {s.photo_url ? (
                      <img
                        src={s.photo_url}
                        alt={`${s.first_name} ${s.last_name}`}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 shrink-0">
                        {s.first_name[0]}
                        {s.last_name[0]}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {s.first_name} {s.last_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.birth_date || 'Date non renseignée'}
                        {s.blood_type ? ` · ${s.blood_type}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Fiche détaillée */}
        <div className="lg:col-span-8">
          {!activeSenior ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm text-slate-500">
                Sélectionnez ou ajoutez un senior pour consulter sa fiche médicale et ses contacts d’urgence.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                  <div className="flex items-center gap-4">
                    {activeSenior.photo_url ? (
                      <img
                        src={activeSenior.photo_url}
                        alt={`${activeSenior.first_name} ${activeSenior.last_name}`}
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 rounded-full object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-lg font-bold text-[#3B82F6]">
                        {activeSenior.first_name[0]}
                        {activeSenior.last_name[0]}
                      </div>
                    )}
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        {activeSenior.first_name} {activeSenior.last_name}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Né(e) le {activeSenior.birth_date || 'Non renseigné'} <span aria-hidden="true">·</span> Groupe
                        sanguin : <span className="font-mono font-semibold text-slate-800">{activeSenior.blood_type || '—'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isPremium) {
                          navigate('/subscription');
                          return;
                        }
                        await exportSeniorPdf({
                          senior: activeSenior,
                          medications: medications.filter((m) => m.senior_id === activeSenior.id),
                          appointments: appointments.filter((a) => a.senior_id === activeSenior.id),
                          contacts: activeContacts,
                          familyName: family?.name || 'Famille',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isPremium ? 'Exporter PDF' : 'Export PDF (Premium)'}
                    </button>

                    {canManageCare(role) && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(activeSenior)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSenior(activeSenior)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Supprimer
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">Allergies connues</h3>
                    <p className="mt-1.5 text-sm text-slate-900">
                      {activeSenior.allergies || 'Aucune allergie renseignée.'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">Informations médicales</h3>
                    <p className="mt-1.5 text-sm text-slate-900 whitespace-pre-line">
                      {activeSenior.medical_info || 'Aucune information complémentaire.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Contacts d'urgence */}
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">Contacts d’urgence</h3>
                    <p className="text-xs text-slate-500">
                      Médecin traitant, proche référent ou service d’intervention rapide.
                    </p>
                  </div>
                  {canManageCare(role) && (
                    <button
                      type="button"
                      onClick={openNewContact}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Ajouter un contact
                    </button>
                  )}
                </div>

                {activeContacts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Aucun contact d’urgence enregistré pour {activeSenior.first_name}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeContacts.map((c) => (
                      <div key={c.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            {c.name}{' '}
                            <span className="text-xs font-normal text-slate-500">· {c.relationship}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600 font-mono">
                            {c.phone}
                            {c.email ? ` · ${c.email}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={`tel:${c.phone}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Phone className="h-3.5 w-3.5 text-[#3B82F6]" />
                            Appeler
                          </a>
                          {canManageCare(role) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditContact(c)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Modifier contact"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteContact(c.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                aria-label="Supprimer contact"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Senior */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingSenior ? 'Modifier le dossier senior' : 'Ajouter un senior'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSenior} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Prénom</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Nom</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date de naissance</label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Groupe sanguin</label>
                  <select
                    value={bloodType}
                    onChange={(e) => setBloodType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Non renseigné</option>
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Allergies</label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Ex. Pénicilline, arachides..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Informations médicales</label>
                <textarea
                  rows={3}
                  value={medicalInfo}
                  onChange={(e) => setMedicalInfo(e.target.value)}
                  placeholder="Antécédents, pathologies, médecin traitant..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Photo du senior</label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPhoto ? 'Envoi...' : 'Choisir une photo'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {photoUrl && (
                    <span className="text-xs text-[#16A34A] font-medium">Photo prête</span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-60"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Contact d'urgence */}
      {contactModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingContact ? 'Modifier le contact' : 'Ajouter un contact d’urgence'}
              </h3>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nom complet</label>
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Dr. Sophie Laurent"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Lien / Relation</label>
                <input
                  type="text"
                  required
                  value={cRelationship}
                  onChange={(e) => setCRelationship(e.target.value)}
                  placeholder="Médecin traitant, Fille, Voisin..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Téléphone</label>
                <input
                  type="tel"
                  required
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="06 12 34 56 78"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email (optionnel)</label>
                <input
                  type="email"
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setContactModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-60"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
