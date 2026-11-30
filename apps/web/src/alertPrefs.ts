import { DEFAULT_ALERT_DAYS, chosenDays } from '@adv/shared';

const KEY = 'adv.alert.prefs';

export interface AlertPrefs { days: number; sound: boolean }

export function readAlertPrefs(): AlertPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '');
    return { days: chosenDays(Number(raw.days), DEFAULT_ALERT_DAYS), sound: raw.sound !== false };
  } catch {
    return { days: DEFAULT_ALERT_DAYS, sound: true };
  }
}

export function writeAlertPrefs(p: AlertPrefs) {
  localStorage.setItem(KEY, JSON.stringify({ days: chosenDays(p.days), sound: p.sound }));
  window.dispatchEvent(new Event('adv-alert-prefs'));
}
