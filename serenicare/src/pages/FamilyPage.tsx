import { AlertCircle, Check, Copy, Mail, Plus, Trash2, X } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import {
  canInviteMembers,
  canManageFamilyMembers,
  FREE_PLAN_LIMITS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type FamilyRole,
} from '../types/database';

export const FamilyPage: React.FC = () => {
  const { workspace, family, user, role, isPremium, refreshWorkspace, navigate } = useApp();
  const members = workspace?.members || [];
  const invitations = workspace?.family_invitations || [];

  const [familyNameInput, setFamilyNameInput] = useState(family?.name || '');
  const [savingFamily, setSavingFamily] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<FamilyRole, 'owner'>>('caregiver');
  const [inviting, setInviting] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canAddMember = isPremium || members.length < FREE_PLAN_LIMITS.members;

  const handleRenameFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !familyNameInput.trim()) return;
    setSavingFamily(true);
    setError(null);
    setSuccess(null);
    try {
      await careService.updateFamilyName(family.id, familyNameInput.trim());
      await refreshWorkspace();
      setSuccess('Nom de la famille mis à jour.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setSavingFamily(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family) return;
    setInviting(true);
    setError(null);
    try {
      await careService.inviteFamilyMember({
        family_id: family.id,
        invited_email: inviteEmail.trim(),
        role: inviteRole,
      });
      await refreshWorkspace();
      setInviteEmail('');
      setInviteOpen(false);
      setSuccess('Invitation créée. Partagez le lien d’invitation avec votre proche.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’envoyer l’invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: FamilyRole) => {
    setError(null);
    try {
      await careService.updateMemberRole(memberId, nextRole);
      await refreshWorkspace();
      setSuccess('Rôle mis à jour.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification impossible.');
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError(null);
    try {
      await careService.removeMember(memberId);
      await refreshWorkspace();
      setSuccess('Membre retiré de la famille.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const copyInviteLink = async (token: string) => {
    const url = `${window.location.origin}/register?invite=${token}`;
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  return (
    <AppShell
      title="Famille & Aidants"
      subtitle={
        isPremium
          ? `${members.length} membres actifs (illimité)`
          : `${members.length} / ${FREE_PLAN_LIMITS.members} aidants sur la formule Gratuite`
      }
      actions={
        canInviteMembers(role) ? (
          canAddMember ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInviteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Inviter un proche
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B82F6] bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#3B82F6] whitespace-nowrap shrink-0"
            >
              Limite 2/2 atteinte · Passer Premium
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
      {success && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#16A34A]">
          {success}
        </div>
      )}

      {/* Family Name Settings */}
      {canInviteMembers(role) && (
        <form
          onSubmit={handleRenameFamily}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="flex-1 max-w-md">
            <label htmlFor="fam-name" className="block text-xs font-medium text-slate-700">
              Nom de l’espace familial
            </label>
            <input
              id="fam-name"
              type="text"
              value={familyNameInput}
              onChange={(e) => setFamilyNameInput(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={savingFamily}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            {savingFamily ? 'Enregistrement...' : 'Renommer la famille'}
          </button>
        </form>
      )}

      {/* Members Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">Membres de la famille</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Membre</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => {
                const profile = m.profile;
                const isSelf = m.user_id === user?.id;
                return (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {profile?.avatar_url ? (
                          <img
                            src={profile.avatar_url}
                            alt={profile.full_name}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#3B82F6]">
                            {(profile?.full_name || profile?.email || 'U').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className="font-medium text-slate-900">
                          {profile?.full_name || 'Membre'}
                          {isSelf && <span className="ml-1.5 text-xs text-slate-400">(Vous)</span>}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{profile?.email || '—'}</td>
                    <td className="px-4 py-3">
                      {canManageFamilyMembers(role) && !isSelf ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value as FamilyRole)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          {(['owner', 'admin', 'caregiver', 'viewer'] as FamilyRole[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-700">{ROLE_LABELS[m.role]}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManageFamilyMembers(role) && !isSelf && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                          title="Retirer ce membre"
                          aria-label="Retirer ce membre"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invitations */}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">Invitations envoyées</h2>
          <Mail className="h-4 w-4 text-slate-400" />
        </div>
        {invitations.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Aucune invitation en cours.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {invitations.map((inv) => (
              <div key={inv.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{inv.invited_email}</p>
                  <p className="text-xs text-slate-500">
                    {ROLE_LABELS[inv.role]} <span aria-hidden="true">·</span> Statut :{' '}
                    {inv.status === 'accepted' ? 'Acceptée' : inv.status === 'expired' ? 'Expirée' : 'En attente'}
                  </p>
                </div>
                {inv.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => copyInviteLink(inv.token)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedToken === inv.token ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" /> Lien copié
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copier le lien d’invitation
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">Inviter un membre</h3>
              <button type="button" onClick={() => setInviteOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleInvite} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Email du proche</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="marc@exemple.fr"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Rôle attribué</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Exclude<FamilyRole, 'owner'>)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {(['admin', 'caregiver', 'viewer'] as Array<Exclude<FamilyRole, 'owner'>>).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-slate-500">{ROLE_DESCRIPTIONS[inviteRole]}</p>
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600"
                >
                  {inviting ? 'Création...' : 'Envoyer l’invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
