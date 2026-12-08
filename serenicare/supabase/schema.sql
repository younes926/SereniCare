-- SereniCare — Schéma complet PostgreSQL / Supabase
-- Exécuter ce script dans l'éditeur SQL de Supabase avant le déploiement.

create extension if not exists "pgcrypto";

-- 1. Families
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- 2. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  primary_family_id uuid references public.families(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3. Family Members
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'caregiver', 'viewer')) default 'caregiver',
  created_at timestamptz not null default now(),
  unique (family_id, user_id)
);

-- 4. Seniors
create table if not exists public.seniors (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  birth_date date,
  blood_type text,
  allergies text,
  medical_info text,
  photo_url text,
  created_at timestamptz not null default now()
);

-- 5. Medications
create table if not exists public.medications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  name text not null,
  dosage text not null,
  time text not null,
  frequency text not null,
  notes text,
  created_at timestamptz not null default now()
);

-- 6. Medication Logs
create table if not exists public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  status text not null check (status in ('taken', 'missed')),
  scheduled_date date not null default current_date,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);

-- 7. Appointments
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  title text not null,
  date date not null,
  time text not null,
  location text,
  status text not null check (status in ('scheduled', 'completed', 'cancelled')) default 'scheduled',
  notes text,
  created_at timestamptz not null default now()
);

-- 8. Documents
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  file_url text not null,
  file_name text,
  document_type text not null check (document_type in ('ordonnance', 'analyse', 'radio', 'compte rendu', 'autre')) default 'autre',
  created_at timestamptz not null default now()
);

-- 9. Emergency Contacts
create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.seniors(id) on delete cascade,
  name text not null,
  relationship text not null,
  phone text not null,
  email text,
  created_at timestamptz not null default now()
);

-- 10. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  body text not null,
  type text not null check (type in ('médicament', 'rendez-vous', 'invitation', 'abonnement')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 11. Family Invitations
create table if not exists public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  invited_email text not null,
  role text not null check (role in ('admin', 'caregiver', 'viewer')) default 'caregiver',
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null check (status in ('pending', 'accepted', 'expired')) default 'pending',
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

-- 12. Subscriptions
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null unique references public.families(id) on delete cascade,
  plan text not null check (plan in ('free', 'premium')) default 'free',
  status text not null default 'active',
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz not null default now()
);

-- 13. Payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  amount integer not null,
  status text not null,
  created_at timestamptz not null default now()
);

-- 14. Activities
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  type text not null,
  message text not null,
  senior_id uuid references public.seniors(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Helper functions for RLS
create or replace function public.get_user_family_role(target_family_id uuid)
returns text
language sql
stable
security definer
as $$
  select role from public.family_members
  where family_id = target_family_id and user_id = auth.uid()
  limit 1;
$$;

create or replace function public.is_family_member(target_family_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.family_members
    where family_id = target_family_id and user_id = auth.uid()
  );
$$;

-- Trigger on new user registration: auto-create profile, family, owner membership, and free subscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_family_id uuid;
  user_full_name text;
  family_title text;
begin
  user_full_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));
  family_title := coalesce(nullif(new.raw_user_meta_data->>'family_name', ''), 'Famille ' || user_full_name);

  insert into public.families (name) values (family_title) returning id into new_family_id;

  insert into public.profiles (id, email, full_name, primary_family_id)
  values (new.id, new.email, user_full_name, new_family_id);

  insert into public.family_members (family_id, user_id, role)
  values (new_family_id, new.id, 'owner');

  insert into public.subscriptions (family_id, plan, status)
  values (new_family_id, 'free', 'active');

  insert into public.notifications (family_id, title, body, type)
  values (new_family_id, 'Bienvenue sur SereniCare', 'Votre espace familial a été créé. Ajoutez votre premier senior pour démarrer.', 'abonnement');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.seniors enable row level security;
alter table public.medications enable row level security;
alter table public.medication_logs enable row level security;
alter table public.appointments enable row level security;
alter table public.documents enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.notifications enable row level security;
alter table public.family_invitations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.activities enable row level security;

-- Profiles policies
create policy "profiles_select_family" on public.profiles for select
  using (id = auth.uid() or primary_family_id in (select family_id from public.family_members where user_id = auth.uid()));
create policy "profiles_update_self" on public.profiles for update
  using (id = auth.uid());

-- Families policies
create policy "families_select_member" on public.families for select
  using (public.is_family_member(id));
create policy "families_update_owner_admin" on public.families for update
  using (public.get_user_family_role(id) in ('owner', 'admin'));

-- Family members policies
create policy "members_select_member" on public.family_members for select
  using (public.is_family_member(family_id));
create policy "members_manage_owner" on public.family_members for all
  using (public.get_user_family_role(family_id) = 'owner');

-- Seniors policies
create policy "seniors_select_member" on public.seniors for select
  using (public.is_family_member(family_id));
create policy "seniors_write_admin" on public.seniors for all
  using (public.get_user_family_role(family_id) in ('owner', 'admin'));

-- Medications policies
create policy "meds_select_member" on public.medications for select
  using (public.is_family_member(family_id));
create policy "meds_write_admin" on public.medications for all
  using (public.get_user_family_role(family_id) in ('owner', 'admin'));

-- Medication logs policies (caregivers can insert/update logs)
create policy "med_logs_select_member" on public.medication_logs for select
  using (public.is_family_member(family_id));
create policy "med_logs_write_caregiver" on public.medication_logs for insert
  with check (public.get_user_family_role(family_id) in ('owner', 'admin', 'caregiver'));

-- Appointments policies
create policy "appointments_select_member" on public.appointments for select
  using (public.is_family_member(family_id));
create policy "appointments_write_admin" on public.appointments for all
  using (public.get_user_family_role(family_id) in ('owner', 'admin'));

-- Documents policies
create policy "documents_select_member" on public.documents for select
  using (public.is_family_member(family_id));
create policy "documents_write_admin" on public.documents for all
  using (public.get_user_family_role(family_id) in ('owner', 'admin'));

-- Emergency contacts policies
create policy "contacts_select_member" on public.emergency_contacts for select
  using (exists (select 1 from public.seniors s where s.id = senior_id and public.is_family_member(s.family_id)));
create policy "contacts_write_admin" on public.emergency_contacts for all
  using (exists (select 1 from public.seniors s where s.id = senior_id and public.get_user_family_role(s.family_id) in ('owner', 'admin')));

-- Notifications, Invitations, Subscriptions, Payments, Activities
create policy "notifications_select_member" on public.notifications for select
  using (public.is_family_member(family_id));
create policy "notifications_update_member" on public.notifications for update
  using (public.is_family_member(family_id));
create policy "notifications_insert_member" on public.notifications for insert
  using (public.get_user_family_role(family_id) in ('owner', 'admin', 'caregiver'));

create policy "invitations_select_member" on public.family_invitations for select
  using (public.is_family_member(family_id));
create policy "invitations_manage_owner_admin" on public.family_invitations for all
  using (public.get_user_family_role(family_id) in ('owner', 'admin'));

create policy "subscriptions_select_member" on public.subscriptions for select
  using (public.is_family_member(family_id));
create policy "payments_select_owner" on public.payments for select
  using (public.get_user_family_role(family_id) = 'owner');

create policy "activities_select_member" on public.activities for select
  using (public.is_family_member(family_id));
create policy "activities_insert_caregiver" on public.activities for insert
  with check (public.get_user_family_role(family_id) in ('owner', 'admin', 'caregiver'));

-- Storage buckets (create via dashboard or SQL)
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('documents', 'documents', true) on conflict do nothing;
