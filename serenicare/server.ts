import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import Stripe from 'stripe';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_VERCEL = Boolean(process.env.VERCEL);

const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'serenicare-data')
  : path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function loadOrCreateSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  const secretPath = path.resolve(DATA_DIR, '.session_secret');
  try {
    if (fs.existsSync(secretPath)) {
      const saved = fs.readFileSync(secretPath, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
  } catch {
    // Regenerate below if unreadable
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  } catch {
    // Non-fatal in read-only environments
  }
  return generated;
}

const SESSION_SECRET = loadOrCreateSessionSecret();

const db = new DatabaseSync(path.resolve(DATA_DIR, 'serenicare.db'));
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL DEFAULT '',
    avatar_url TEXT,
    primary_family_id TEXT REFERENCES families(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS auth_accounts (
    user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    reset_token TEXT,
    reset_expires_at TEXT
  );

  CREATE TABLE IF NOT EXISTS family_members (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'caregiver', 'viewer')) DEFAULT 'caregiver',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (family_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS seniors (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_date TEXT,
    blood_type TEXT,
    allergies TEXT,
    medical_info TEXT,
    photo_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS medications (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    senior_id TEXT NOT NULL REFERENCES seniors(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    time TEXT NOT NULL,
    frequency TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS medication_logs (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
    senior_id TEXT NOT NULL REFERENCES seniors(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('taken', 'missed')),
    scheduled_date TEXT NOT NULL,
    taken_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    senior_id TEXT NOT NULL REFERENCES seniors(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    location TEXT,
    status TEXT NOT NULL CHECK (status IN ('scheduled', 'completed', 'cancelled')) DEFAULT 'scheduled',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    senior_id TEXT NOT NULL REFERENCES seniors(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_name TEXT,
    document_type TEXT NOT NULL CHECK (document_type IN ('ordonnance', 'analyse', 'radio', 'compte rendu', 'autre')) DEFAULT 'autre',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS emergency_contacts (
    id TEXT PRIMARY KEY,
    senior_id TEXT NOT NULL REFERENCES seniors(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('médicament', 'rendez-vous', 'invitation', 'abonnement')),
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS family_invitations (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    invited_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'caregiver', 'viewer')) DEFAULT 'caregiver',
    token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'expired')) DEFAULT 'pending',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL UNIQUE REFERENCES families(id) ON DELETE CASCADE,
    plan TEXT NOT NULL CHECK (plan IN ('free', 'premium')) DEFAULT 'free',
    status TEXT NOT NULL DEFAULT 'active',
    stripe_customer_id TEXT,
    stripe_subscription_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    senior_id TEXT REFERENCES seniors(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

const SESSION_COOKIE_NAME = 'serenicare_session';
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 365;

function signToken(payload: { userId: string; email: string }): string {
  const exp = Date.now() + SESSION_MAX_AGE_MS;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function extractTokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '');
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
    sameSite: secure ? 'none' : 'lax',
    secure,
  });
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    path: '/',
    sameSite: secure ? 'none' : 'lax',
    secure,
  });
}

function verifyToken(token: string): { userId: string; email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      userId: string;
      email: string;
      exp: number;
    };
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return { userId: parsed.userId, email: parsed.email };
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: {
    userId: string;
    email: string;
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Authentification requise' });
    return;
  }
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expirée ou invalide' });
    return;
  }
  req.authUser = verified;
  next();
}

function getMembership(userId: string, familyId: string): { role: string } | undefined {
  return db
    .prepare('SELECT role FROM family_members WHERE user_id = ? AND family_id = ?')
    .get(userId, familyId) as { role: string } | undefined;
}

function getSubscriptionPlan(familyId: string): 'free' | 'premium' {
  const sub = db
    .prepare('SELECT plan, status FROM subscriptions WHERE family_id = ?')
    .get(familyId) as { plan: string; status: string } | undefined;
  if (sub && sub.plan === 'premium' && sub.status === 'active') {
    return 'premium';
  }
  return 'free';
}

function addActivity(familyId: string, type: string, message: string, seniorId: string | null = null) {
  db.prepare(
    'INSERT INTO activities (id, family_id, type, message, senior_id) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), familyId, type, message, seniorId);
}

function addNotification(
  familyId: string,
  title: string,
  body: string,
  type: 'médicament' | 'rendez-vous' | 'invitation' | 'abonnement'
) {
  db.prepare(
    'INSERT INTO notifications (id, family_id, title, body, type, read) VALUES (?, ?, ?, ?, ?, 0)'
  ).run(crypto.randomUUID(), familyId, title, body, type);
}

const app = express();
app.set('trust proxy', 1);

function cleanEnvSecret(raw?: string): string {
  let v = (raw || '').trim().replace(/^["']|["']$/g, '').trim();
  if (/^[A-Z0-9_]+\s*=/.test(v)) {
    v = v.replace(/^[A-Z0-9_]+\s*=\s*/, '').trim().replace(/^["']|["']$/g, '').trim();
  }
  return v;
}

function getRawStripeKey(): string {
  return cleanEnvSecret(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY);
}

function getStripeClient(): Stripe | null {
  const key = getRawStripeKey();
  if (!key || !(key.startsWith('sk_') || key.startsWith('rk_'))) return null;
  return new Stripe(key);
}

function formatStripeApiError(err: unknown, fallbackMessage: string): { status: number; error: string; message: string } {
  const stripeErr = err as { type?: string; code?: string; message?: string } | undefined;
  if (stripeErr?.type === 'StripeAuthenticationError') {
    return {
      status: 503,
      error: 'STRIPE_INVALID_KEY',
      message:
        'La clé secrète Stripe (STRIPE_SECRET_KEY) configurée est invalide ou révoquée. Mettez à jour STRIPE_SECRET_KEY dans le panneau Secrets d’AI Studio (sk_test_... ou sk_live_...).',
    };
  }
  if (stripeErr?.type === 'StripeInvalidRequestError') {
    return {
      status: 400,
      error: 'STRIPE_INVALID_REQUEST',
      message: stripeErr.message || fallbackMessage,
    };
  }
  return {
    status: 500,
    error: 'STRIPE_ERROR',
    message: fallbackMessage,
  };
}

async function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

async function resolveStripeCaller(
  req: Request,
  familyId: string
): Promise<{ userId: string; email: string } | null> {
  const token = extractTokenFromRequest(req);
  if (!token) return null;

  const localUser = verifyToken(token);
  if (localUser) {
    const membership = getMembership(localUser.userId, familyId);
    if (membership && membership.role === 'owner') return localUser;
    return null;
  }

  const supabaseAdmin = await getSupabaseAdmin();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (!error && data.user) {
      const { data: member } = await supabaseAdmin
        .from('family_members')
        .select('role')
        .eq('family_id', familyId)
        .eq('user_id', data.user.id)
        .single();
      if (member?.role === 'owner') {
        return { userId: data.user.id, email: data.user.email || '' };
      }
    }
    return null;
  }

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (url && anonKey) {
    const { createClient } = await import('@supabase/supabase-js');
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await userClient.auth.getUser(token);
    if (!error && data.user) {
      const { data: member } = await userClient
        .from('family_members')
        .select('role')
        .eq('family_id', familyId)
        .eq('user_id', data.user.id)
        .single();
      if (member?.role === 'owner') {
        return { userId: data.user.id, email: data.user.email || '' };
      }
    }
  }
  return null;
}

function resolveAppUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

// Stripe Webhook MUST be mounted before express.json() to preserve raw body
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !webhookSecret) {
    res.status(400).json({ error: 'Webhook Stripe non configuré' });
    return;
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    res.status(400).json({ error: 'Signature Stripe manquante' });
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Signature invalide' });
    return;
  }

  try {
    const supabaseAdmin = await getSupabaseAdmin();
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const familyId = session.metadata?.family_id || session.client_reference_id;
      if (familyId) {
        if (supabaseAdmin) {
          await supabaseAdmin
            .from('subscriptions')
            .update({
              plan: 'premium',
              status: 'active',
              stripe_customer_id: typeof session.customer === 'string' ? session.customer : null,
              stripe_subscription_id: typeof session.subscription === 'string' ? session.subscription : null,
            })
            .eq('family_id', familyId);
          await supabaseAdmin.from('payments').insert({
            family_id: familyId,
            amount: session.amount_total ?? 499,
            status: 'paid',
          });
          await supabaseAdmin.from('notifications').insert({
            family_id: familyId,
            title: 'Abonnement Premium activé',
            body: 'Votre famille bénéficie désormais de toutes les fonctionnalités Premium.',
            type: 'abonnement',
            read: false,
          });
        } else {
          db.prepare(
            `UPDATE subscriptions
             SET plan = 'premium', status = 'active', stripe_customer_id = ?, stripe_subscription_id = ?
             WHERE family_id = ?`
          ).run(
            typeof session.customer === 'string' ? session.customer : null,
            typeof session.subscription === 'string' ? session.subscription : null,
            familyId
          );
          db.prepare('INSERT INTO payments (id, family_id, amount, status) VALUES (?, ?, ?, ?)').run(
            crypto.randomUUID(),
            familyId,
            session.amount_total ?? 499,
            'paid'
          );
          addNotification(
            familyId,
            'Abonnement Premium activé',
            'Votre famille bénéficie désormais de toutes les fonctionnalités Premium.',
            'abonnement'
          );
        }
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription;
      if (supabaseAdmin) {
        const { data: existing } = await supabaseAdmin
          .from('subscriptions')
          .select('family_id')
          .eq('stripe_subscription_id', sub.id)
          .single();
        if (existing?.family_id) {
          await supabaseAdmin
            .from('subscriptions')
            .update({ plan: 'free', status: 'cancelled' })
            .eq('family_id', existing.family_id);
        }
      } else {
        const existing = db
          .prepare('SELECT family_id FROM subscriptions WHERE stripe_subscription_id = ?')
          .get(sub.id) as { family_id: string } | undefined;
        if (existing) {
          db.prepare("UPDATE subscriptions SET plan = 'free', status = 'cancelled' WHERE family_id = ?").run(
            existing.family_id
          );
          addNotification(
            existing.family_id,
            'Abonnement résilié',
            'Votre formule est repassée sur le plan Gratuit.',
            'abonnement'
          );
        }
      }
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Stripe webhook processing error:', err);
    res.status(500).json({ error: 'Erreur interne webhook' });
  }
});

app.use(express.json({ limit: '8mb' }));

// Health & Config Check (never exposes secrets)
const ADSENSE_CLIENT_REGEX = /^ca-pub-\d{10,20}$/;
const ADSENSE_SLOT_REGEX = /^\d{6,20}$/;

function sanitizeAdSenseClient(raw?: string): string {
  const val = (raw || '').trim();
  return ADSENSE_CLIENT_REGEX.test(val) ? val : 'ca-pub-8976029480683903';
}

function sanitizeAdSenseSlot(raw?: string): string {
  const val = (raw || '').trim();
  return ADSENSE_SLOT_REGEX.test(val) ? val : '2801345462';
}

app.get('/api/health', (_req, res) => {
  const adsClient = sanitizeAdSenseClient(
    process.env.VITE_ADSENSE_CLIENT_ID || process.env.ADSENSE_CLIENT_ID
  );
  const landingSlot = sanitizeAdSenseSlot(
    process.env.VITE_ADSENSE_SLOT_LANDING || process.env.ADSENSE_SLOT_LANDING
  );
  const dashboardSlot = sanitizeAdSenseSlot(
    process.env.VITE_ADSENSE_SLOT_DASHBOARD || process.env.ADSENSE_SLOT_DASHBOARD
  );
  res.json({
    ok: true,
    stripeConfigured: Boolean(getStripeClient()),
    supabaseConfigured: Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY),
    adsenseClientId: adsClient,
    adsenseSlots: {
      landing: landingSlot,
      dashboard: dashboardSlot,
    },
  });
});

app.get('/ads.txt', (_req, res) => {
  const adsClient = sanitizeAdSenseClient(
    process.env.VITE_ADSENSE_CLIENT_ID || process.env.ADSENSE_CLIENT_ID
  );
  const pubId = adsClient.replace(/^ca-/, '');
  res.status(200).type('text/plain').send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
});

app.get('/robots.txt', (req, res) => {
  const appUrl = resolveAppUrl(req);
  res
    .status(200)
    .type('text/plain')
    .send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /ads.txt',
        'Disallow: /api/',
        'Disallow: /dashboard',
        'Disallow: /seniors',
        'Disallow: /medications',
        'Disallow: /appointments',
        'Disallow: /documents',
        'Disallow: /family',
        'Disallow: /notifications',
        'Disallow: /subscription',
        'Disallow: /profile',
        'Disallow: /reset-password',
        '',
        `Sitemap: ${appUrl}/sitemap.xml`,
        '',
      ].join('\n')
    );
});

app.get('/sitemap.xml', (req, res) => {
  const appUrl = resolveAppUrl(req);
  const today = new Date().toISOString().slice(0, 10);
  res
    .status(200)
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${appUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>\n`
    );
});

// ---------------- AUTH ROUTES (Local SQLite fallback when Supabase env vars are unset) ----------------

app.post('/api/auth/register', (req, res) => {
  const { email, password, full_name, family_name, invite_token } = req.body ?? {};
  if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Email valide et mot de passe de 6 caractères minimum requis.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const displayName = typeof full_name === 'string' && full_name.trim() ? full_name.trim() : normalizedEmail.split('@')[0];
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'Un compte existe déjà avec cet email.' });
    return;
  }

  const userId = crypto.randomUUID();
  let familyId = '';
  let assignedRole: 'owner' | 'admin' | 'caregiver' | 'viewer' = 'owner';

  if (typeof invite_token === 'string' && invite_token.trim()) {
    const inv = db
      .prepare("SELECT * FROM family_invitations WHERE token = ? AND status = 'pending'")
      .get(invite_token.trim()) as
      | { id: string; family_id: string; role: 'admin' | 'caregiver' | 'viewer'; expires_at: string }
      | undefined;
    if (inv && new Date(inv.expires_at).getTime() > Date.now()) {
      familyId = inv.family_id;
      assignedRole = inv.role;
      db.prepare("UPDATE family_invitations SET status = 'accepted' WHERE id = ?").run(inv.id);
    }
  }

  if (!familyId) {
    familyId = crypto.randomUUID();
    const famTitle =
      typeof family_name === 'string' && family_name.trim()
        ? family_name.trim()
        : `Famille ${displayName}`;
    db.prepare('INSERT INTO families (id, name) VALUES (?, ?)').run(familyId, famTitle);
    db.prepare("INSERT INTO subscriptions (id, family_id, plan, status) VALUES (?, ?, 'free', 'active')").run(
      crypto.randomUUID(),
      familyId
    );
  }

  db.prepare(
    'INSERT INTO profiles (id, email, full_name, primary_family_id) VALUES (?, ?, ?, ?)'
  ).run(userId, normalizedEmail, displayName, familyId);

  db.prepare('INSERT INTO auth_accounts (user_id, email, password_hash) VALUES (?, ?, ?)').run(
    userId,
    normalizedEmail,
    hashPassword(password)
  );

  db.prepare('INSERT INTO family_members (id, family_id, user_id, role) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    familyId,
    userId,
    assignedRole
  );

  if (assignedRole === 'owner') {
    addNotification(
      familyId,
      'Bienvenue sur SereniCare',
      'Votre espace familial a été créé avec succès. Ajoutez votre premier senior pour démarrer.',
      'abonnement'
    );
    addActivity(familyId, 'family', `${displayName} a créé l’espace familial.`);
  } else {
    addActivity(familyId, 'family', `${displayName} a rejoint la famille.`);
  }

  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(userId);
  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  const token = signToken({ userId, email: normalizedEmail });
  setSessionCookie(req, res, token);

  res.status(201).json({ user: profile, family, role: assignedRole, token });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email et mot de passe requis.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const account = db
    .prepare('SELECT * FROM auth_accounts WHERE email = ?')
    .get(normalizedEmail) as { user_id: string; email: string; password_hash: string } | undefined;

  if (!account || !verifyPassword(password, account.password_hash)) {
    res.status(401).json({ error: 'Identifiants incorrects.' });
    return;
  }

  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(account.user_id) as
    | { id: string; primary_family_id: string | null }
    | undefined;
  if (!profile) {
    res.status(401).json({ error: 'Profil introuvable.' });
    return;
  }

  const membership = db
    .prepare('SELECT family_id, role FROM family_members WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(profile.id) as { family_id: string; role: string } | undefined;

  const familyId = profile.primary_family_id || membership?.family_id || null;
  const family = familyId ? db.prepare('SELECT * FROM families WHERE id = ?').get(familyId) : null;
  const role = membership?.role || 'viewer';
  const token = signToken({ userId: profile.id, email: normalizedEmail });
  setSessionCookie(req, res, token);

  res.json({ user: profile, family, role, token });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.authUser!.userId) as
    | { id: string; primary_family_id: string | null }
    | undefined;
  if (!profile) {
    res.status(404).json({ error: 'Profil introuvable' });
    return;
  }
  const membership = db
    .prepare('SELECT family_id, role FROM family_members WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(profile.id) as { family_id: string; role: string } | undefined;
  const familyId = profile.primary_family_id || membership?.family_id || null;
  const family = familyId ? db.prepare('SELECT * FROM families WHERE id = ?').get(familyId) : null;
  const freshToken = signToken({ userId: req.authUser!.userId, email: req.authUser!.email });
  setSessionCookie(req, res, freshToken);
  res.json({ user: profile, family, role: membership?.role || 'viewer', token: freshToken });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Adresse email invalide.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const account = db.prepare('SELECT user_id FROM auth_accounts WHERE email = ?').get(normalizedEmail) as
    | { user_id: string }
    | undefined;
  if (account) {
    const resetToken = crypto.randomBytes(24).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 30).toISOString();
    db.prepare('UPDATE auth_accounts SET reset_token = ?, reset_expires_at = ? WHERE user_id = ?').run(
      resetToken,
      expires,
      account.user_id
    );
    res.json({
      ok: true,
      message: 'Un lien de réinitialisation a été préparé pour votre compte.',
      resetPath: `/reset-password?token=${resetToken}`,
    });
    return;
  }
  res.json({
    ok: true,
    message: 'Si un compte correspond à cet email, un lien de réinitialisation a été envoyé.',
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { token, password } = req.body ?? {};
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    return;
  }
  if (typeof token === 'string' && token.trim()) {
    const account = db
      .prepare('SELECT user_id, reset_expires_at FROM auth_accounts WHERE reset_token = ?')
      .get(token.trim()) as { user_id: string; reset_expires_at: string | null } | undefined;
    if (!account || !account.reset_expires_at || new Date(account.reset_expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Lien de réinitialisation invalide ou expiré.' });
      return;
    }
    db.prepare(
      'UPDATE auth_accounts SET password_hash = ?, reset_token = NULL, reset_expires_at = NULL WHERE user_id = ?'
    ).run(hashPassword(password), account.user_id);
    res.json({ ok: true });
    return;
  }
  // Authenticated password change
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const verified = verifyToken(header.slice(7).trim());
    if (verified) {
      db.prepare('UPDATE auth_accounts SET password_hash = ? WHERE user_id = ?').run(
        hashPassword(password),
        verified.userId
      );
      res.json({ ok: true });
      return;
    }
  }
  res.status(400).json({ error: 'Jeton de réinitialisation manquant.' });
});

// ---------------- PROFILE UPDATE ----------------
app.patch('/api/db/profile', requireAuth, (req: AuthedRequest, res) => {
  const { full_name, avatar_url } = req.body ?? {};
  const userId = req.authUser!.userId;
  if (typeof full_name === 'string') {
    db.prepare('UPDATE profiles SET full_name = ? WHERE id = ?').run(full_name.trim(), userId);
  }
  if (typeof avatar_url === 'string' || avatar_url === null) {
    db.prepare('UPDATE profiles SET avatar_url = ? WHERE id = ?').run(avatar_url, userId);
  }
  const updated = db.prepare('SELECT * FROM profiles WHERE id = ?').get(userId);
  res.json(updated);
});

// ---------------- SECURE FILE UPLOADS ----------------
app.post('/api/uploads', requireAuth, (req: AuthedRequest, res) => {
  const { fileName, mimeType, base64Data } = req.body ?? {};
  if (typeof fileName !== 'string' || typeof base64Data !== 'string') {
    res.status(400).json({ error: 'Fichier invalide.' });
    return;
  }
  const allowedExts = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt']);
  const ext = path.extname(fileName).toLowerCase() || '.bin';
  if (!allowedExts.has(ext)) {
    res.status(400).json({ error: 'Format de fichier non autorisé (PDF, PNG, JPG, WEBP, TXT).' });
    return;
  }
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    res.status(413).json({ error: 'Le fichier dépasse la limite de 5 Mo.' });
    return;
  }
  const safeName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Chemin de fichier invalide.' });
    return;
  }
  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({
    url: `/api/uploads/${safeName}`,
    fileName: path.basename(fileName),
    mimeType: typeof mimeType === 'string' ? mimeType : 'application/octet-stream',
  });
});

app.get('/api/uploads/:filename', (req, res) => {
  const requested = path.basename(req.params.filename);
  const resolved = path.resolve(UPLOADS_DIR, requested);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Fichier introuvable' });
    return;
  }
  res.sendFile(resolved);
});

// ---------------- FAMILY WORKSPACE BOOTSTRAP ----------------
app.get('/api/db/workspace/:familyId', requireAuth, (req: AuthedRequest, res) => {
  const { familyId } = req.params;
  const membership = getMembership(req.authUser!.userId, familyId);
  if (!membership) {
    res.status(403).json({ error: 'Accès non autorisé à cette famille' });
    return;
  }

  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  const members = db
    .prepare(
      `SELECT fm.*, p.email as p_email, p.full_name as p_full_name, p.avatar_url as p_avatar_url, p.primary_family_id as p_primary_family_id, p.created_at as p_created_at
       FROM family_members fm
       JOIN profiles p ON p.id = fm.user_id
       WHERE fm.family_id = ?
       ORDER BY fm.created_at ASC`
    )
    .all(familyId)
    .map((row: Record<string, unknown>) => ({
      id: row.id,
      family_id: row.family_id,
      user_id: row.user_id,
      role: row.role,
      created_at: row.created_at,
      profile: {
        id: row.user_id,
        email: row.p_email,
        full_name: row.p_full_name,
        avatar_url: row.p_avatar_url,
        primary_family_id: row.p_primary_family_id,
        created_at: row.p_created_at,
      },
    }));

  const seniors = db.prepare('SELECT * FROM seniors WHERE family_id = ? ORDER BY created_at DESC').all(familyId);
  const medications = db.prepare('SELECT * FROM medications WHERE family_id = ? ORDER BY time ASC').all(familyId);
  const medication_logs = db
    .prepare('SELECT * FROM medication_logs WHERE family_id = ? ORDER BY created_at DESC')
    .all(familyId);
  const appointments = db
    .prepare('SELECT * FROM appointments WHERE family_id = ? ORDER BY date ASC, time ASC')
    .all(familyId);
  const documents = db
    .prepare('SELECT * FROM documents WHERE family_id = ? ORDER BY created_at DESC')
    .all(familyId);
  const emergency_contacts = db
    .prepare(
      `SELECT ec.* FROM emergency_contacts ec
       JOIN seniors s ON s.id = ec.senior_id
       WHERE s.family_id = ?
       ORDER BY ec.created_at ASC`
    )
    .all(familyId);
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE family_id = ? ORDER BY created_at DESC')
    .all(familyId)
    .map((n: Record<string, unknown>) => ({ ...n, read: Boolean(n.read) }));
  const family_invitations = db
    .prepare('SELECT * FROM family_invitations WHERE family_id = ? ORDER BY created_at DESC')
    .all(familyId);
  const subscription = db.prepare('SELECT * FROM subscriptions WHERE family_id = ?').get(familyId) || null;
  const payments =
    membership.role === 'owner'
      ? db.prepare('SELECT * FROM payments WHERE family_id = ? ORDER BY created_at DESC').all(familyId)
      : [];
  const activities = db
    .prepare('SELECT * FROM activities WHERE family_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(familyId);

  res.json({
    family,
    role: membership.role,
    members,
    seniors,
    medications,
    medication_logs,
    appointments,
    documents,
    emergency_contacts,
    notifications,
    family_invitations,
    subscription,
    payments,
    activities,
  });
});

// ---------------- FAMILY MANAGEMENT ----------------
app.patch('/api/db/families/:familyId', requireAuth, (req: AuthedRequest, res) => {
  const { familyId } = req.params;
  const membership = getMembership(req.authUser!.userId, familyId);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Action réservée aux propriétaires ou administrateurs.' });
    return;
  }
  const { name } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Nom de famille invalide.' });
    return;
  }
  db.prepare('UPDATE families SET name = ? WHERE id = ?').run(name.trim(), familyId);
  res.json(db.prepare('SELECT * FROM families WHERE id = ?').get(familyId));
});

app.post('/api/db/family-invitations', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, invited_email, role } = req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Seuls les propriétaires et administrateurs peuvent inviter.' });
    return;
  }
  if (typeof invited_email !== 'string' || !invited_email.includes('@')) {
    res.status(400).json({ error: 'Email d’invitation invalide.' });
    return;
  }
  const plan = getSubscriptionPlan(family_id);
  const memberCount = (
    db.prepare('SELECT COUNT(*) as c FROM family_members WHERE family_id = ?').get(family_id) as { c: number }
  ).c;
  if (plan === 'free' && memberCount >= 2) {
    res.status(402).json({
      error: 'Limite du plan Gratuit atteinte (2 aidants maximum). Passez à Premium pour inviter sans limite.',
    });
    return;
  }
  const validRole = ['admin', 'caregiver', 'viewer'].includes(role) ? role : 'caregiver';
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(20).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
  db.prepare(
    'INSERT INTO family_invitations (id, family_id, invited_email, role, token, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, family_id, invited_email.trim().toLowerCase(), validRole, token, 'pending', expiresAt);

  addNotification(
    family_id,
    'Nouvelle invitation envoyée',
    `Invitation envoyée à ${invited_email.trim().toLowerCase()} (${validRole}).`,
    'invitation'
  );
  addActivity(family_id, 'invitation', `Invitation envoyée à ${invited_email.trim().toLowerCase()}`);
  res.status(201).json(db.prepare('SELECT * FROM family_invitations WHERE id = ?').get(id));
});

app.patch('/api/db/family-members/:memberId', requireAuth, (req: AuthedRequest, res) => {
  const { memberId } = req.params;
  const { role } = req.body ?? {};
  const target = db.prepare('SELECT * FROM family_members WHERE id = ?').get(memberId) as
    | { id: string; family_id: string; user_id: string; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Membre introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, target.family_id);
  if (!membership || membership.role !== 'owner') {
    res.status(403).json({ error: 'Seul le propriétaire peut modifier les rôles.' });
    return;
  }
  if (!['owner', 'admin', 'caregiver', 'viewer'].includes(role)) {
    res.status(400).json({ error: 'Rôle invalide' });
    return;
  }
  if (target.user_id === req.authUser!.userId && role !== 'owner') {
    res.status(400).json({ error: 'Vous ne pouvez pas rétrograder votre propre compte propriétaire.' });
    return;
  }
  db.prepare('UPDATE family_members SET role = ? WHERE id = ?').run(role, memberId);
  addActivity(target.family_id, 'family', `Rôle mis à jour vers ${role}.`);
  res.json(db.prepare('SELECT * FROM family_members WHERE id = ?').get(memberId));
});

app.delete('/api/db/family-members/:memberId', requireAuth, (req: AuthedRequest, res) => {
  const { memberId } = req.params;
  const target = db.prepare('SELECT * FROM family_members WHERE id = ?').get(memberId) as
    | { id: string; family_id: string; user_id: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Membre introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, target.family_id);
  if (!membership || membership.role !== 'owner') {
    res.status(403).json({ error: 'Seul le propriétaire peut retirer un membre.' });
    return;
  }
  if (target.user_id === req.authUser!.userId) {
    res.status(400).json({ error: 'Le propriétaire ne peut pas se supprimer lui-même.' });
    return;
  }
  db.prepare('DELETE FROM family_members WHERE id = ?').run(memberId);
  addActivity(target.family_id, 'family', 'Un membre a été retiré de la famille.');
  res.json({ ok: true });
});

// ---------------- SENIORS CRUD ----------------
app.post('/api/db/seniors', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, first_name, last_name, birth_date, blood_type, allergies, medical_info, photo_url } =
    req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants pour ajouter un senior.' });
    return;
  }
  const plan = getSubscriptionPlan(family_id);
  const seniorCount = (
    db.prepare('SELECT COUNT(*) as c FROM seniors WHERE family_id = ?').get(family_id) as { c: number }
  ).c;
  if (plan === 'free' && seniorCount >= 1) {
    res.status(402).json({
      error: 'Limite du plan Gratuit atteinte (1 senior). Passez à Premium pour suivre plusieurs seniors.',
    });
    return;
  }
  if (typeof first_name !== 'string' || !first_name.trim() || typeof last_name !== 'string' || !last_name.trim()) {
    res.status(400).json({ error: 'Prénom et nom requis.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO seniors (id, family_id, first_name, last_name, birth_date, blood_type, allergies, medical_info, photo_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    family_id,
    first_name.trim(),
    last_name.trim(),
    birth_date || null,
    blood_type || null,
    allergies || null,
    medical_info || null,
    photo_url || null
  );
  addActivity(family_id, 'senior', `Profil créé pour ${first_name.trim()} ${last_name.trim()}.`, id);
  res.status(201).json(db.prepare('SELECT * FROM seniors WHERE id = ?').get(id));
});

app.patch('/api/db/seniors/:id', requireAuth, (req: AuthedRequest, res) => {
  const senior = db.prepare('SELECT * FROM seniors WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string; first_name: string; last_name: string }
    | undefined;
  if (!senior) {
    res.status(404).json({ error: 'Senior introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, senior.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const { first_name, last_name, birth_date, blood_type, allergies, medical_info, photo_url } = req.body ?? {};
  db.prepare(
    `UPDATE seniors SET first_name = ?, last_name = ?, birth_date = ?, blood_type = ?, allergies = ?, medical_info = ?, photo_url = ?
     WHERE id = ?`
  ).run(
    typeof first_name === 'string' && first_name.trim() ? first_name.trim() : senior.first_name,
    typeof last_name === 'string' && last_name.trim() ? last_name.trim() : senior.last_name,
    birth_date ?? null,
    blood_type ?? null,
    allergies ?? null,
    medical_info ?? null,
    photo_url ?? null,
    senior.id
  );
  addActivity(senior.family_id, 'senior', `Dossier mis à jour pour ${first_name || senior.first_name}.`, senior.id);
  res.json(db.prepare('SELECT * FROM seniors WHERE id = ?').get(senior.id));
});

app.delete('/api/db/seniors/:id', requireAuth, (req: AuthedRequest, res) => {
  const senior = db.prepare('SELECT * FROM seniors WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string; first_name: string; last_name: string }
    | undefined;
  if (!senior) {
    res.status(404).json({ error: 'Senior introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, senior.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  db.prepare('DELETE FROM seniors WHERE id = ?').run(senior.id);
  addActivity(senior.family_id, 'senior', `Fiche de ${senior.first_name} ${senior.last_name} supprimée.`);
  res.json({ ok: true });
});

// ---------------- EMERGENCY CONTACTS CRUD ----------------
app.post('/api/db/emergency-contacts', requireAuth, (req: AuthedRequest, res) => {
  const { senior_id, name, relationship, phone, email } = req.body ?? {};
  const senior = db.prepare('SELECT * FROM seniors WHERE id = ?').get(senior_id) as
    | { id: string; family_id: string }
    | undefined;
  if (!senior) {
    res.status(404).json({ error: 'Senior introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, senior.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO emergency_contacts (id, senior_id, name, relationship, phone, email) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, senior_id, String(name || '').trim(), String(relationship || '').trim(), String(phone || '').trim(), email || null);
  addActivity(senior.family_id, 'contact', `Contact d'urgence ${name} ajouté.`, senior_id);
  res.status(201).json(db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(id));
});

app.patch('/api/db/emergency-contacts/:id', requireAuth, (req: AuthedRequest, res) => {
  const contact = db
    .prepare(
      `SELECT ec.*, s.family_id FROM emergency_contacts ec JOIN seniors s ON s.id = ec.senior_id WHERE ec.id = ?`
    )
    .get(req.params.id) as { id: string; family_id: string; senior_id: string } | undefined;
  if (!contact) {
    res.status(404).json({ error: 'Contact introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, contact.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const { name, relationship, phone, email } = req.body ?? {};
  db.prepare('UPDATE emergency_contacts SET name = ?, relationship = ?, phone = ?, email = ? WHERE id = ?').run(
    String(name || '').trim(),
    String(relationship || '').trim(),
    String(phone || '').trim(),
    email || null,
    contact.id
  );
  res.json(db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(contact.id));
});

app.delete('/api/db/emergency-contacts/:id', requireAuth, (req: AuthedRequest, res) => {
  const contact = db
    .prepare(
      `SELECT ec.id, s.family_id FROM emergency_contacts ec JOIN seniors s ON s.id = ec.senior_id WHERE ec.id = ?`
    )
    .get(req.params.id) as { id: string; family_id: string } | undefined;
  if (!contact) {
    res.status(404).json({ error: 'Contact introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, contact.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  db.prepare('DELETE FROM emergency_contacts WHERE id = ?').run(contact.id);
  res.json({ ok: true });
});

// ---------------- MEDICATIONS & LOGS ----------------
app.post('/api/db/medications', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, senior_id, name, dosage, time, frequency, notes } = req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO medications (id, family_id, senior_id, name, dosage, time, frequency, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, family_id, senior_id, String(name || '').trim(), String(dosage || '').trim(), String(time || '08:00'), String(frequency || 'Quotidien'), notes || null);
  addActivity(family_id, 'medication', `Traitement ${name} (${dosage}) ajouté.`, senior_id);
  res.status(201).json(db.prepare('SELECT * FROM medications WHERE id = ?').get(id));
});

app.patch('/api/db/medications/:id', requireAuth, (req: AuthedRequest, res) => {
  const med = db.prepare('SELECT * FROM medications WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string }
    | undefined;
  if (!med) {
    res.status(404).json({ error: 'Médicament introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, med.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const { senior_id, name, dosage, time, frequency, notes } = req.body ?? {};
  db.prepare(
    'UPDATE medications SET senior_id = ?, name = ?, dosage = ?, time = ?, frequency = ?, notes = ? WHERE id = ?'
  ).run(senior_id, String(name || '').trim(), String(dosage || '').trim(), time, frequency, notes || null, med.id);
  res.json(db.prepare('SELECT * FROM medications WHERE id = ?').get(med.id));
});

app.delete('/api/db/medications/:id', requireAuth, (req: AuthedRequest, res) => {
  const med = db.prepare('SELECT * FROM medications WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string; name: string }
    | undefined;
  if (!med) {
    res.status(404).json({ error: 'Médicament introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, med.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  db.prepare('DELETE FROM medications WHERE id = ?').run(med.id);
  addActivity(med.family_id, 'medication', `Traitement ${med.name} supprimé.`);
  res.json({ ok: true });
});

app.post('/api/db/medication-logs', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, medication_id, senior_id, status, scheduled_date } = req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || membership.role === 'viewer') {
    res.status(403).json({ error: 'Action non autorisée en lecture seule.' });
    return;
  }
  if (status !== 'taken' && status !== 'missed') {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  const med = db.prepare('SELECT name FROM medications WHERE id = ?').get(medication_id) as
    | { name: string }
    | undefined;
  const id = crypto.randomUUID();
  const takenAt = status === 'taken' ? new Date().toISOString() : null;
  const dateStr = scheduled_date || new Date().toISOString().slice(0, 10);
  db.prepare(
    'INSERT INTO medication_logs (id, family_id, medication_id, senior_id, status, scheduled_date, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, family_id, medication_id, senior_id, status, dateStr, takenAt);

  if (status === 'missed') {
    addNotification(
      family_id,
      'Prise de médicament oubliée',
      `La prise de ${med?.name || 'médicament'} prévue le ${dateStr} a été marquée comme oubliée.`,
      'médicament'
    );
  }
  addActivity(
    family_id,
    'medication_log',
    `${med?.name || 'Médicament'} marqué comme ${status === 'taken' ? 'pris' : 'oublié'}.`,
    senior_id
  );
  res.status(201).json(db.prepare('SELECT * FROM medication_logs WHERE id = ?').get(id));
});

// ---------------- APPOINTMENTS ----------------
app.post('/api/db/appointments', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, senior_id, title, date, time, location, status, notes } = req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO appointments (id, family_id, senior_id, title, date, time, location, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    family_id,
    senior_id,
    String(title || '').trim(),
    date,
    time,
    location || null,
    status || 'scheduled',
    notes || null
  );
  addNotification(
    family_id,
    'Nouveau rendez-vous médical',
    `${title} prévu le ${date} à ${time}.`,
    'rendez-vous'
  );
  addActivity(family_id, 'appointment', `Rendez-vous "${title}" planifié le ${date}.`, senior_id);
  res.status(201).json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));
});

app.patch('/api/db/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string }
    | undefined;
  if (!appt) {
    res.status(404).json({ error: 'Rendez-vous introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, appt.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const { senior_id, title, date, time, location, status, notes } = req.body ?? {};
  db.prepare(
    'UPDATE appointments SET senior_id = ?, title = ?, date = ?, time = ?, location = ?, status = ?, notes = ? WHERE id = ?'
  ).run(senior_id, String(title || '').trim(), date, time, location || null, status || 'scheduled', notes || null, appt.id);
  res.json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id));
});

app.delete('/api/db/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string; title: string }
    | undefined;
  if (!appt) {
    res.status(404).json({ error: 'Rendez-vous introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, appt.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  db.prepare('DELETE FROM appointments WHERE id = ?').run(appt.id);
  addActivity(appt.family_id, 'appointment', `Rendez-vous "${appt.title}" supprimé.`);
  res.json({ ok: true });
});

// ---------------- DOCUMENTS ----------------
app.post('/api/db/documents', requireAuth, (req: AuthedRequest, res) => {
  const { family_id, senior_id, file_url, file_name, document_type } = req.body ?? {};
  const membership = getMembership(req.authUser!.userId, family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  const plan = getSubscriptionPlan(family_id);
  const docCount = (
    db.prepare('SELECT COUNT(*) as c FROM documents WHERE family_id = ?').get(family_id) as { c: number }
  ).c;
  if (plan === 'free' && docCount >= 20) {
    res.status(402).json({
      error: 'Limite du plan Gratuit atteinte (20 documents). Passez à Premium pour un stockage illimité.',
    });
    return;
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO documents (id, family_id, senior_id, file_url, file_name, document_type) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, family_id, senior_id, file_url, file_name || null, document_type || 'autre');
  addActivity(family_id, 'document', `Document (${document_type}) ajouté : ${file_name || 'Fichier'}.`, senior_id);
  res.status(201).json(db.prepare('SELECT * FROM documents WHERE id = ?').get(id));
});

app.delete('/api/db/documents/:id', requireAuth, (req: AuthedRequest, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, doc.family_id);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    res.status(403).json({ error: 'Droits insuffisants.' });
    return;
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(doc.id);
  addActivity(doc.family_id, 'document', 'Un document médical a été supprimé.');
  res.json({ ok: true });
});

// ---------------- NOTIFICATIONS ----------------
app.patch('/api/db/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const notif = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id) as
    | { id: string; family_id: string }
    | undefined;
  if (!notif) {
    res.status(404).json({ error: 'Notification introuvable' });
    return;
  }
  const membership = getMembership(req.authUser!.userId, notif.family_id);
  if (!membership) {
    res.status(403).json({ error: 'Accès non autorisé.' });
    return;
  }
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(notif.id);
  res.json({ ok: true });
});

app.post('/api/db/notifications/:familyId/read-all', requireAuth, (req: AuthedRequest, res) => {
  const membership = getMembership(req.authUser!.userId, req.params.familyId);
  if (!membership) {
    res.status(403).json({ error: 'Accès non autorisé.' });
    return;
  }
  db.prepare('UPDATE notifications SET read = 1 WHERE family_id = ?').run(req.params.familyId);
  res.json({ ok: true });
});

// ---------------- STRIPE CHECKOUT & PORTAL ----------------
app.post('/api/stripe/checkout', async (req, res) => {
  const { family_id } = req.body ?? {};
  if (typeof family_id !== 'string' || !family_id) {
    res.status(400).json({ error: 'Identifiant famille manquant.' });
    return;
  }
  const caller = await resolveStripeCaller(req, family_id);
  if (!caller) {
    res.status(403).json({ error: 'Seul le propriétaire peut gérer l’abonnement.' });
    return;
  }

  const stripe = getStripeClient();
  if (!stripe) {
    const rawKey = getRawStripeKey();
    const isPublishable = rawKey.startsWith('pk_');
    res.status(503).json({
      error: isPublishable ? 'STRIPE_PUBLISHABLE_KEY_USED' : 'STRIPE_NOT_CONFIGURED',
      message: isPublishable
        ? 'Vous avez saisi une clé publique Stripe (pk_...). Remplacez STRIPE_SECRET_KEY dans vos Secrets par votre clé secrète Stripe (sk_test_... ou sk_live_...).'
        : 'Stripe n’est pas encore configuré sur ce serveur. Ajoutez votre clé secrète STRIPE_SECRET_KEY (sk_test_... ou sk_live_...) dans le panneau Secrets d’AI Studio.',
    });
    return;
  }

  try {
    const appUrl = resolveAppUrl(req);
    const rawPriceId = cleanEnvSecret(process.env.STRIPE_PRICE_ID_PREMIUM);
    const priceId = rawPriceId.startsWith('price_') ? rawPriceId : '';
    const inlineLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      {
        price_data: {
          currency: 'eur',
          product_data: {
            name: 'SereniCare Premium',
            description: 'Seniors, membres et documents illimités + Export PDF et historique complet',
          },
          unit_amount: 499,
          recurring: { interval: 'month' },
        },
        quantity: 1,
      },
    ];

    const createSession = (lineItems: Stripe.Checkout.SessionCreateParams.LineItem[]) =>
      stripe.checkout.sessions.create({
        mode: 'subscription',
        customer_email: caller.email || undefined,
        client_reference_id: family_id,
        metadata: { family_id },
        line_items: lineItems,
        success_url: `${appUrl}/subscription?checkout=success`,
        cancel_url: `${appUrl}/subscription?checkout=cancelled`,
      });

    let session: Stripe.Checkout.Session;
    try {
      session = await createSession(priceId ? [{ price: priceId, quantity: 1 }] : inlineLineItems);
    } catch (innerErr) {
      const e = innerErr as { type?: string; message?: string };
      if (priceId && e?.type === 'StripeInvalidRequestError' && e?.message?.includes('No such price')) {
        session = await createSession(inlineLineItems);
      } else {
        throw innerErr;
      }
    }
    res.json({ url: session.url });
  } catch (err) {
    const formatted = formatStripeApiError(err, 'Impossible de créer la session Stripe Checkout.');
    res.status(formatted.status).json({ error: formatted.error, message: formatted.message });
  }
});

app.post('/api/stripe/portal', async (req, res) => {
  const { family_id } = req.body ?? {};
  if (typeof family_id !== 'string' || !family_id) {
    res.status(400).json({ error: 'Identifiant famille manquant.' });
    return;
  }
  const caller = await resolveStripeCaller(req, family_id);
  if (!caller) {
    res.status(403).json({ error: 'Seul le propriétaire peut accéder au portail client.' });
    return;
  }
  const stripe = getStripeClient();
  if (!stripe) {
    const rawKey = getRawStripeKey();
    const isPublishable = rawKey.startsWith('pk_');
    res.status(503).json({
      error: isPublishable ? 'STRIPE_PUBLISHABLE_KEY_USED' : 'STRIPE_NOT_CONFIGURED',
      message: isPublishable
        ? 'Vous avez saisi une clé publique Stripe (pk_...). Remplacez STRIPE_SECRET_KEY par votre clé secrète (sk_test_... ou sk_live_...).'
        : 'Configurez STRIPE_SECRET_KEY (sk_test_... ou sk_live_...) dans les Secrets pour ouvrir le portail client Stripe.',
    });
    return;
  }

  let customerId: string | null = null;
  const supabaseAdmin = await getSupabaseAdmin();
  if (supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('family_id', family_id)
      .single();
    customerId = data?.stripe_customer_id ?? null;
  } else {
    const sub = db
      .prepare('SELECT stripe_customer_id FROM subscriptions WHERE family_id = ?')
      .get(family_id) as { stripe_customer_id: string | null } | undefined;
    customerId = sub?.stripe_customer_id ?? null;
  }

  if (!customerId) {
    res.status(400).json({ error: 'Aucun client Stripe rattaché à cette famille.' });
    return;
  }

  try {
    const appUrl = resolveAppUrl(req);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${appUrl}/subscription`,
    });
    res.json({ url: portalSession.url });
  } catch (err) {
    const formatted = formatStripeApiError(err, 'Impossible d’ouvrir le portail client Stripe.');
    res.status(formatted.status).json({ error: formatted.error, message: formatted.message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest(req.originalUrl);
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
          .replace(/await wsTransport\.disconnect\(\);/g, 'return;')
          .replace(/wsTransport\.send\(data\);/g, 'return;');
        res.status(200).type('application/javascript').send(code);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('ads.txt') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (
        req.path === '/ads.txt' ||
        req.path === '/robots.txt' ||
        req.path === '/sitemap.xml' ||
        req.path.startsWith('/api/')
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SereniCare server listening on http://0.0.0.0:${PORT}`);
  });
}

export default app;

if (!IS_VERCEL) {
  startServer();
}
