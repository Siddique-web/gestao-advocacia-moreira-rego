import { ALERT_DAY_CHOICES, DEFAULT_ALERT_DAYS, chosenDays } from '@adv/shared';

const KEY = 'adv.alert.prefs';

export interface AlertPrefs {
  days: number[];
  sound: boolean;
}

function cleanDays(value: unknown): number[] {
  const raw = Array.isArray(value) ? value : [value];
  const allowed = new Set<number>(ALERT_DAY_CHOICES);
  const days = [...new Set(raw.map((n) => chosenDays(Number(n))).filter((n) => allowed.has(n)))].sort((a, b) => b - a);
  return days.length ? days : [DEFAULT_ALERT_DAYS];
}

export function readAlertPrefs(): AlertPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '');
    return { days: cleanDays(raw.days), sound: raw.sound !== false };
  } catch {
    return { days: [DEFAULT_ALERT_DAYS], sound: true };
  }
}

export function prefsFromMember(days?: number[], sound?: boolean): AlertPrefs | null {
  if (!days?.length && sound == null) return null;
  return { days: cleanDays(days?.length ? days : [DEFAULT_ALERT_DAYS]), sound: sound !== false };
}

export function writeAlertPrefs(prefs: AlertPrefs) {
  const next = { days: cleanDays(prefs.days), sound: prefs.sound };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event('adv-alert-prefs'));
  return next;
}
