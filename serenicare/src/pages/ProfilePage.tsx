import { AlertCircle, CheckCircle2, LogOut, Upload } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { ROLE_LABELS } from '../types/database';

export const ProfilePage: React.FC = () => {
  const { user, family, role, updateLocalProfile, refreshWorkspace, logout } = useApp();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await careService.uploadFile(file, 'avatars');
      setAvatarUrl(uploaded.url);
      const updated = await careService.updateProfile(user.id, { avatar_url: uploaded.url });
      updateLocalProfile(updated);
      await refreshWorkspace();
      setSuccess('Photo de profil mise à jour.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour de l’avatar.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await careService.updateProfile(user.id, {
        full_name: fullName.trim(),
        avatar_url: avatarUrl || null,
      });
      updateLocalProfile(updated);
      await refreshWorkspace();
      setSuccess('Profil enregistré.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    setError(null);
    setSuccess(null);
    try {
      await careService.resetPassword(newPassword);
      setNewPassword('');
      setSuccess('Mot de passe modifié avec succès.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier le mot de passe.');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppShell
      title="Mon profil"
      subtitle="Informations personnelles, sécurité du compte et installation mobile."
      actions={
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5" />
          Déconnexion
        </button>
      }
    >
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSaveProfile} className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-lg font-bold text-[#3B82F6]">
                {(fullName || user?.email || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Téléversement...' : 'Changer de photo'}
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
              <p className="mt-1.5 text-xs text-slate-500">
                {family?.name || 'Famille'} <span aria-hidden="true">·</span> {ROLE_LABELS[role]}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Nom complet</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Adresse email</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#3B82F6] px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-60"
          >
            {saving ? 'Enregistrement...' : 'Mettre à jour le profil'}
          </button>
        </form>

        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handlePasswordChange} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Changer de mot de passe</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700">Nouveau mot de passe</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="6 caractères minimum"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={savingPw}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              {savingPw ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900">Application mobile (PWA)</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Installez SereniCare sur votre ordinateur ou smartphone pour accéder directement aux fiches d’urgence et
              aux traitements.
            </p>
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </div>
    </AppShell>
  );
};
