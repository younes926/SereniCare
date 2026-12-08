export type FamilyRole = 'owner' | 'admin' | 'caregiver' | 'viewer';

export type DocumentType = 'ordonnance' | 'analyse' | 'radio' | 'compte rendu' | 'autre';

export type MedicationStatus = 'taken' | 'missed';

export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled';

export type NotificationType = 'médicament' | 'rendez-vous' | 'invitation' | 'abonnement';

export type SubscriptionPlan = 'free' | 'premium';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  primary_family_id: string | null;
  created_at: string;
}

export interface Family {
  id: string;
  name: string;
  created_at: string;
}

export interface FamilyMember {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  created_at: string;
  profile?: Profile;
}

export interface Senior {
  id: string;
  family_id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  blood_type: string | null;
  allergies: string | null;
  medical_info: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface Medication {
  id: string;
  family_id: string;
  senior_id: string;
  name: string;
  dosage: string;
  time: string;
  frequency: string;
  notes: string | null;
  created_at: string;
}

export interface MedicationLog {
  id: string;
  family_id: string;
  medication_id: string;
  senior_id: string;
  status: MedicationStatus;
  scheduled_date: string;
  taken_at: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  family_id: string;
  senior_id: string;
  title: string;
  date: string;
  time: string;
  location: string | null;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
}

export interface CareDocument {
  id: string;
  family_id: string;
  senior_id: string;
  file_url: string;
  file_name?: string | null;
  document_type: DocumentType;
  created_at: string;
}

export interface EmergencyContact {
  id: string;
  senior_id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string | null;
  created_at: string;
}

export interface CareNotification {
  id: string;
  family_id: string;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  created_at: string;
}

export interface FamilyInvitation {
  id: string;
  family_id: string;
  invited_email: string;
  role: Exclude<FamilyRole, 'owner'>;
  token: string;
  status: 'pending' | 'accepted' | 'expired';
  expires_at: string;
  created_at: string;
}

export interface Subscription {
  id: string;
  family_id: string;
  plan: SubscriptionPlan;
  status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  family_id: string;
  amount: number;
  status: string;
  created_at: string;
}

export interface Activity {
  id: string;
  family_id: string;
  type: string;
  message: string;
  senior_id: string | null;
  created_at: string;
}

export interface AuthSession {
  user: Profile;
  token: string;
  family: Family | null;
  role: FamilyRole;
}

export const ROLE_LABELS: Record<FamilyRole, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  caregiver: 'Aidant',
  viewer: 'Observateur',
};

export const ROLE_DESCRIPTIONS: Record<FamilyRole, string> = {
  owner: 'Accès complet, gestion des membres et abonnement',
  admin: 'Gestion des seniors, médicaments, rendez-vous et documents',
  caregiver: 'Validation des médicaments et consultation des dossiers',
  viewer: 'Consultation en lecture seule uniquement',
};

export function canManageCare(role: FamilyRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canLogMedications(role: FamilyRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'caregiver';
}

export function canManageFamilyMembers(role: FamilyRole): boolean {
  return role === 'owner';
}

export function canInviteMembers(role: FamilyRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageSubscription(role: FamilyRole): boolean {
  return role === 'owner';
}

export const FREE_PLAN_LIMITS = {
  seniors: 1,
  members: 2,
  documents: 20,
} as const;
