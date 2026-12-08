import type { Appointment, Medication, MedicationLog, Senior } from '../types/database';

export interface LocalReminderPrefs {
  enabled: boolean;
  medLeadMinutes: number;
  apptLeadMinutes: number;
}

export interface LocalReminderItem {
  key: string;
  kind: 'medication' | 'appointment';
  title: string;
  body: string;
  seniorName: string;
  scheduledAt: number;
  remindAt: number;
  timeLabel: string;
  targetPath: '/medications' | '/appointments';
  fired: boolean;
}

export interface InAppReminderToast {
  id: string;
  kind: 'medication' | 'appointment' | 'test';
  title: string;
  body: string;
  targetPath: string;
  createdAt: number;
}

const PREFS_STORAGE_KEY = 'serenicare_reminder_prefs';
const FIRED_STORAGE_KEY = 'serenicare_fired_reminders';

const DEFAULT_PREFS: LocalReminderPrefs = {
  enabled: true,
  medLeadMinutes: 15,
  apptLeadMinutes: 60,
};

export function loadReminderPrefs(): LocalReminderPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<LocalReminderPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      medLeadMinutes:
        typeof parsed.medLeadMinutes === 'number' && parsed.medLeadMinutes >= 0
          ? parsed.medLeadMinutes
          : DEFAULT_PREFS.medLeadMinutes,
      apptLeadMinutes:
        typeof parsed.apptLeadMinutes === 'number' && parsed.apptLeadMinutes >= 0
          ? parsed.apptLeadMinutes
          : DEFAULT_PREFS.apptLeadMinutes,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveReminderPrefs(prefs: LocalReminderPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function loadFiredMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FIRED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 7;
    const cleaned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && ts > cutoff) {
        cleaned[k] = ts;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function markReminderFired(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadFiredMap();
    map[key] = Date.now();
    window.localStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function parseDateAndTime(dateStr: string, timeStr: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]) - 1;
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const d = new Date(year, month, day, hour, minute, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatLocalDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export async function showNativeLocalNotification(params: {
  title: string;
  body: string;
  tag: string;
  targetPath: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: params.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: params.tag,
    data: { url: params.targetPath },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    const notif = new window.Notification(params.title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function buildUpcomingLocalReminders(params: {
  seniors: Senior[];
  medications: Medication[];
  medicationLogs: MedicationLog[];
  appointments: Appointment[];
  prefs: LocalReminderPrefs;
  now?: number;
}): LocalReminderItem[] {
  const now = params.now ?? Date.now();
  const nowDate = new Date(now);
  const todayStr = formatLocalDateISO(nowDate);
  const tomorrowDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1);
  const tomorrowStr = formatLocalDateISO(tomorrowDate);

  const seniorMap = new Map(params.seniors.map((s) => [s.id, `${s.first_name} ${s.last_name}`.trim()]));
  const loggedTodayMedIds = new Set(
    params.medicationLogs.filter((l) => l.scheduled_date === todayStr).map((l) => l.medication_id)
  );
  const firedMap = loadFiredMap();
  const items: LocalReminderItem[] = [];

  for (const med of params.medications) {
    const seniorName = seniorMap.get(med.senior_id) || 'Senior';
    const isLoggedToday = loggedTodayMedIds.has(med.id);
    const todayTarget = parseDateAndTime(todayStr, med.time);
    const tomorrowTarget = parseDateAndTime(tomorrowStr, med.time);

    let scheduledDate: Date | null = null;
    let dateKey = todayStr;

    if (todayTarget && !isLoggedToday && todayTarget.getTime() + 1000 * 60 * 30 >= now) {
      scheduledDate = todayTarget;
      dateKey = todayStr;
    } else if (tomorrowTarget) {
      scheduledDate = tomorrowTarget;
      dateKey = tomorrowStr;
    }

    if (!scheduledDate) continue;
    const scheduledAt = scheduledDate.getTime();
    const remindAt = scheduledAt - params.prefs.medLeadMinutes * 60 * 1000;
    const key = `med:${med.id}:${dateKey}:${params.prefs.medLeadMinutes}`;

    items.push({
      key,
      kind: 'medication',
      title: `Médicament · ${med.name} (${med.dosage})`,
      body: `${seniorName} — prévu à ${med.time}${med.frequency ? ` (${med.frequency})` : ''}`,
      seniorName,
      scheduledAt,
      remindAt,
      timeLabel: `${dateKey === todayStr ? 'Aujourd’hui' : 'Demain'} à ${med.time}`,
      targetPath: '/medications',
      fired: Boolean(firedMap[key]),
    });
  }

  const horizonMs = now + 1000 * 60 * 60 * 48; // next 48 hours
  for (const appt of params.appointments) {
    if (appt.status !== 'scheduled') continue;
    const scheduledDate = parseDateAndTime(appt.date, appt.time);
    if (!scheduledDate) continue;
    const scheduledAt = scheduledDate.getTime();
    if (scheduledAt + 1000 * 60 * 30 < now || scheduledAt > horizonMs) continue;

    const seniorName = seniorMap.get(appt.senior_id) || 'Senior';
    const remindAt = scheduledAt - params.prefs.apptLeadMinutes * 60 * 1000;
    const key = `appt:${appt.id}:${appt.date}_${appt.time}:${params.prefs.apptLeadMinutes}`;

    items.push({
      key,
      kind: 'appointment',
      title: `Rendez-vous · ${appt.title}`,
      body: `${seniorName} — ${appt.date} à ${appt.time}${appt.location ? ` (${appt.location})` : ''}`,
      seniorName,
      scheduledAt,
      remindAt,
      timeLabel: `${appt.date === todayStr ? 'Aujourd’hui' : appt.date} à ${appt.time}`,
      targetPath: '/appointments',
      fired: Boolean(firedMap[key]),
    });
  }

  return items.sort((a, b) => a.remindAt - b.remindAt);
}

export function getDueLocalReminders(items: LocalReminderItem[], now = Date.now()): LocalReminderItem[] {
  return items.filter(
    (item) => !item.fired && now >= item.remindAt && now <= item.scheduledAt + 1000 * 60 * 30
  );
}
