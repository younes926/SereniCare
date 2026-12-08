import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Activity,
  Appointment,
  AuthSession,
  CareDocument,
  CareNotification,
  DocumentType,
  EmergencyContact,
  Family,
  FamilyInvitation,
  FamilyMember,
  FamilyRole,
  Medication,
  MedicationLog,
  MedicationStatus,
  Payment,
  Profile,
  Senior,
  Subscription,
} from '../types/database';

export interface WorkspaceData {
  family: Family | null;
  role: FamilyRole;
  members: FamilyMember[];
  seniors: Senior[];
  medications: Medication[];
  medication_logs: MedicationLog[];
  appointments: Appointment[];
  documents: CareDocument[];
  emergency_contacts: EmergencyContact[];
  notifications: CareNotification[];
  family_invitations: FamilyInvitation[];
  subscription: Subscription | null;
  payments: Payment[];
  activities: Activity[];
}

let inMemoryToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      credentials: 'same-origin',
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw new Error('La requête a expiré. Veuillez réessayer.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && inMemoryToken) {
      inMemoryToken = null;
      onUnauthorizedHandler?.();
    }
    throw new Error(data.message || data.error || 'Une erreur est survenue.');
  }
  return data as T;
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

export const careService = {
  async register(input: {
    email: string;
    password: string;
    fullName: string;
    familyName?: string;
    inviteToken?: string;
  }): Promise<AuthSession> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: {
            full_name: input.fullName.trim(),
            family_name: input.familyName?.trim() || '',
          },
        },
      });
      if (error) throw new Error(error.message);
      if (!data.user || !data.session) {
        throw new Error('Vérifiez votre boîte email pour confirmer votre inscription.');
      }
      setAuthToken(data.session.access_token);
      if (input.inviteToken) {
        const { data: inv } = await supabase
          .from('family_invitations')
          .select('*')
          .eq('token', input.inviteToken)
          .eq('status', 'pending')
          .single();
        if (inv) {
          await supabase.from('family_members').insert({
            family_id: inv.family_id,
            user_id: data.user.id,
            role: inv.role,
          });
          await supabase.from('profiles').update({ primary_family_id: inv.family_id }).eq('id', data.user.id);
          await supabase.from('family_invitations').update({ status: 'accepted' }).eq('id', inv.id);
        }
      }
      return await this.restoreSession();
    }

    const res = await apiFetch<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        full_name: input.fullName,
        family_name: input.familyName,
        invite_token: input.inviteToken,
      }),
    });
    setAuthToken(res.token);
    return res;
  },

  async login(email: string, password: string): Promise<AuthSession> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw new Error(error.message);
      if (!data.session) throw new Error('Session non disponible.');
      setAuthToken(data.session.access_token);
      return await this.restoreSession();
    }

    const res = await apiFetch<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    return res;
  },

  async restoreSession(): Promise<AuthSession> {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionRes } = await supabase.auth.getSession();
      const session = sessionRes.session;
      if (!session) throw new Error('Non authentifié');
      setAuthToken(session.access_token);
      const [{ data: profile, error: pErr }, { data: membership }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', session.user.id).single(),
        supabase
          .from('family_members')
          .select('family_id, role')
          .eq('user_id', session.user.id)
          .limit(1)
          .maybeSingle(),
      ]);
      if (pErr || !profile) throw new Error('Profil introuvable');
      const familyId = profile.primary_family_id || membership?.family_id;
      const { data: family } = familyId
        ? await supabase.from('families').select('*').eq('id', familyId).single()
        : { data: null };
      return {
        user: profile as Profile,
        token: session.access_token,
        family: (family as Family) || null,
        role: (membership?.role as FamilyRole) || 'owner',
      };
    }

    const me = await apiFetch<{ user: Profile; family: Family | null; role: FamilyRole; token?: string }>('/api/auth/me');
    if (me.token) {
      setAuthToken(me.token);
    }
    return {
      user: me.user,
      family: me.family,
      role: me.role,
      token: me.token || inMemoryToken || '',
    };
  },

  async logout(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    }
    setAuthToken(null);
  },

  async forgotPassword(email: string): Promise<{ message: string; resetPath?: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.message);
      return {
        message: 'Un email de réinitialisation vient d’être envoyé à votre adresse.',
      };
    }
    return await apiFetch<{ message: string; resetPath?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(newPassword: string, token?: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ password: newPassword, token }),
    });
  },

  async fetchWorkspace(familyId: string): Promise<WorkspaceData> {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionRes } = await supabase.auth.getSession();
      const userId = sessionRes.session?.user?.id;
      const [
        famRes,
        membersRes,
        seniorsRes,
        medsRes,
        logsRes,
        apptsRes,
        docsRes,
        notifsRes,
        invitesRes,
        subRes,
        paymentsRes,
        actsRes,
      ] = await Promise.all([
        supabase.from('families').select('*').eq('id', familyId).single(),
        supabase.from('family_members').select('*, profile:profiles(*)').eq('family_id', familyId),
        supabase.from('seniors').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('medications').select('*').eq('family_id', familyId).order('time', { ascending: true }),
        supabase.from('medication_logs').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('appointments').select('*').eq('family_id', familyId).order('date', { ascending: true }),
        supabase.from('documents').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('notifications').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('family_invitations').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('subscriptions').select('*').eq('family_id', familyId).single(),
        supabase.from('payments').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('activities').select('*').eq('family_id', familyId).order('created_at', { ascending: false }).limit(60),
      ]);

      const seniorIds = (seniorsRes.data || []).map((s: Senior) => s.id);
      const contactsRes = seniorIds.length
        ? await supabase.from('emergency_contacts').select('*').in('senior_id', seniorIds)
        : { data: [] };

      const members = (membersRes.data || []) as FamilyMember[];
      const currentMember = members.find((m) => m.user_id === userId);
      return {
        family: (famRes.data as Family) || null,
        role: currentMember?.role || 'viewer',
        members,
        seniors: (seniorsRes.data || []) as Senior[],
        medications: (medsRes.data || []) as Medication[],
        medication_logs: (logsRes.data || []) as MedicationLog[],
        appointments: (apptsRes.data || []) as Appointment[],
        documents: (docsRes.data || []) as CareDocument[],
        emergency_contacts: (contactsRes.data || []) as EmergencyContact[],
        notifications: (notifsRes.data || []) as CareNotification[],
        family_invitations: (invitesRes.data || []) as FamilyInvitation[],
        subscription: (subRes.data as Subscription) || null,
        payments: (paymentsRes.data || []) as Payment[],
        activities: (actsRes.data || []) as Activity[],
      };
    }

    return await apiFetch<WorkspaceData>(`/api/db/workspace/${encodeURIComponent(familyId)}`);
  },

  async uploadFile(file: File, bucket: 'avatars' | 'documents'): Promise<{ url: string; fileName: string }> {
    if (isSupabaseConfigured && supabase) {
      const ext = file.name.split('.').pop() || 'bin';
      const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file);
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      return { url: data.publicUrl, fileName: file.name };
    }

    const base64Data = await fileToBase64(file);
    return await apiFetch<{ url: string; fileName: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ fileName: file.name, mimeType: file.type, base64Data }),
    });
  },

  async updateProfile(userId: string, payload: { full_name?: string; avatar_url?: string | null }): Promise<Profile> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', userId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Profile;
    }
    return await apiFetch<Profile>('/api/db/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async updateFamilyName(familyId: string, name: string): Promise<Family> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('families').update({ name }).eq('id', familyId).select('*').single();
      if (error) throw new Error(error.message);
      return data as Family;
    }
    return await apiFetch<Family>(`/api/db/families/${encodeURIComponent(familyId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },

  async createSenior(payload: Omit<Senior, 'id' | 'created_at'>): Promise<Senior> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('seniors').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      await supabase.from('activities').insert({
        family_id: payload.family_id,
        type: 'senior',
        message: `Profil créé pour ${payload.first_name} ${payload.last_name}.`,
        senior_id: data.id,
      });
      return data as Senior;
    }
    return await apiFetch<Senior>('/api/db/seniors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateSenior(id: string, payload: Partial<Senior>): Promise<Senior> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('seniors').update(payload).eq('id', id).select('*').single();
      if (error) throw new Error(error.message);
      return data as Senior;
    }
    return await apiFetch<Senior>(`/api/db/seniors/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteSenior(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('seniors').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/seniors/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async createEmergencyContact(payload: Omit<EmergencyContact, 'id' | 'created_at'>): Promise<EmergencyContact> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('emergency_contacts').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      return data as EmergencyContact;
    }
    return await apiFetch<EmergencyContact>('/api/db/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateEmergencyContact(id: string, payload: Partial<EmergencyContact>): Promise<EmergencyContact> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('emergency_contacts').update(payload).eq('id', id).select('*').single();
      if (error) throw new Error(error.message);
      return data as EmergencyContact;
    }
    return await apiFetch<EmergencyContact>(`/api/db/emergency-contacts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteEmergencyContact(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('emergency_contacts').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/emergency-contacts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async createMedication(payload: Omit<Medication, 'id' | 'created_at'>): Promise<Medication> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('medications').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      await supabase.from('activities').insert({
        family_id: payload.family_id,
        type: 'medication',
        message: `Traitement ${payload.name} (${payload.dosage}) ajouté.`,
        senior_id: payload.senior_id,
      });
      return data as Medication;
    }
    return await apiFetch<Medication>('/api/db/medications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateMedication(id: string, payload: Partial<Medication>): Promise<Medication> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('medications').update(payload).eq('id', id).select('*').single();
      if (error) throw new Error(error.message);
      return data as Medication;
    }
    return await apiFetch<Medication>(`/api/db/medications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteMedication(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('medications').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/medications/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async logMedication(payload: {
    family_id: string;
    medication_id: string;
    senior_id: string;
    status: MedicationStatus;
    scheduled_date: string;
    medication_name?: string;
  }): Promise<MedicationLog> {
    if (isSupabaseConfigured && supabase) {
      const taken_at = payload.status === 'taken' ? new Date().toISOString() : null;
      const { data, error } = await supabase
        .from('medication_logs')
        .insert({
          family_id: payload.family_id,
          medication_id: payload.medication_id,
          senior_id: payload.senior_id,
          status: payload.status,
          scheduled_date: payload.scheduled_date,
          taken_at,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      if (payload.status === 'missed') {
        await supabase.from('notifications').insert({
          family_id: payload.family_id,
          title: 'Prise de médicament oubliée',
          body: `La prise de ${payload.medication_name || 'médicament'} prévue le ${payload.scheduled_date} a été marquée comme oubliée.`,
          type: 'médicament',
          read: false,
        });
      }
      await supabase.from('activities').insert({
        family_id: payload.family_id,
        type: 'medication_log',
        message: `${payload.medication_name || 'Médicament'} marqué comme ${payload.status === 'taken' ? 'pris' : 'oublié'}.`,
        senior_id: payload.senior_id,
      });
      return data as MedicationLog;
    }
    return await apiFetch<MedicationLog>('/api/db/medication-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async createAppointment(payload: Omit<Appointment, 'id' | 'created_at'>): Promise<Appointment> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('appointments').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      await supabase.from('notifications').insert({
        family_id: payload.family_id,
        title: 'Nouveau rendez-vous médical',
        body: `${payload.title} prévu le ${payload.date} à ${payload.time}.`,
        type: 'rendez-vous',
        read: false,
      });
      await supabase.from('activities').insert({
        family_id: payload.family_id,
        type: 'appointment',
        message: `Rendez-vous "${payload.title}" planifié le ${payload.date}.`,
        senior_id: payload.senior_id,
      });
      return data as Appointment;
    }
    return await apiFetch<Appointment>('/api/db/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAppointment(id: string, payload: Partial<Appointment>): Promise<Appointment> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('appointments').update(payload).eq('id', id).select('*').single();
      if (error) throw new Error(error.message);
      return data as Appointment;
    }
    return await apiFetch<Appointment>(`/api/db/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteAppointment(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('appointments').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/appointments/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async createDocument(payload: {
    family_id: string;
    senior_id: string;
    file_url: string;
    file_name?: string;
    document_type: DocumentType;
  }): Promise<CareDocument> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('documents').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      await supabase.from('activities').insert({
        family_id: payload.family_id,
        type: 'document',
        message: `Document (${payload.document_type}) ajouté : ${payload.file_name || 'Fichier'}.`,
        senior_id: payload.senior_id,
      });
      return data as CareDocument;
    }
    return await apiFetch<CareDocument>('/api/db/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteDocument(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('documents').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async inviteFamilyMember(payload: {
    family_id: string;
    invited_email: string;
    role: Exclude<FamilyRole, 'owner'>;
  }): Promise<FamilyInvitation> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('family_invitations').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      await supabase.from('notifications').insert({
        family_id: payload.family_id,
        title: 'Nouvelle invitation envoyée',
        body: `Invitation envoyée à ${payload.invited_email}.`,
        type: 'invitation',
        read: false,
      });
      return data as FamilyInvitation;
    }
    return await apiFetch<FamilyInvitation>('/api/db/family-invitations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateMemberRole(memberId: string, role: FamilyRole): Promise<FamilyMember> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('family_members')
        .update({ role })
        .eq('id', memberId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as FamilyMember;
    }
    return await apiFetch<FamilyMember>(`/api/db/family-members/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  async removeMember(memberId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('family_members').delete().eq('id', memberId);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/family-members/${encodeURIComponent(memberId)}`, { method: 'DELETE' });
  },

  async markNotificationRead(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  },

  async markAllNotificationsRead(familyId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('family_id', familyId);
      if (error) throw new Error(error.message);
      return;
    }
    await apiFetch(`/api/db/notifications/${encodeURIComponent(familyId)}/read-all`, { method: 'POST' });
  },

  async startStripeCheckout(familyId: string): Promise<string> {
    const res = await apiFetch<{ url: string }>('/api/stripe/checkout', {
      method: 'POST',
      body: JSON.stringify({ family_id: familyId }),
    });
    return res.url;
  },

  async openStripePortal(familyId: string): Promise<string> {
    const res = await apiFetch<{ url: string }>('/api/stripe/portal', {
      method: 'POST',
      body: JSON.stringify({ family_id: familyId }),
    });
    return res.url;
  },
};
