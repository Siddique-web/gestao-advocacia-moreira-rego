// Utilitários de formatação para Moçambique (MZN, NUIT, datas em Africa/Maputo = UTC+2, sem DST).
// Implementado "à mão" (sem Intl) para dar resultados idênticos em browsers e em Hermes (React Native).

export const TIMEZONE = 'Africa/Maputo';
const OFFSET_MS = 2 * 3600 * 1000;

export function uid(): string {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

export const normalize = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Data (YYYY-MM-DD) no fuso de Maputo. */
export function maputoDate(input?: string | Date): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const t = input === undefined ? Date.now() : new Date(input).getTime();
  return new Date(t + OFFSET_MS).toISOString().slice(0, 10);
}
export const todayISO = () => maputoDate();

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysUntil(input: string): number {
  return Math.round((Date.parse(maputoDate(input) + 'T00:00:00Z') - Date.parse(todayISO() + 'T00:00:00Z')) / 86400000);
}

export function formatDate(input?: string): string {
  if (!input) return '—';
  const [y, m, d] = maputoDate(input).split('-');
  return `${d}/${m}/${y}`;
}
export function formatTime(iso?: string): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(11, 16);
}
export const formatDateTime = (iso?: string) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : '—');

/** ISO -> valor para <input type="datetime-local"> (hora de Maputo) */
export function toLocalInput(iso?: string): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(0, 16);
}
/** valor de <input type="datetime-local"> (hora de Maputo) -> ISO UTC */
export function fromLocalInput(v: string): string {
  return new Date(`${v}:00+02:00`).toISOString();
}

/** 1234567.5 -> "1 234 567,50 MT" */
export function formatMZN(value: number, opts: { suffix?: boolean } = {}): string {
  const v = Number.isFinite(value) ? value : 0;
  const [i, d] = Math.abs(v).toFixed(2).split('.');
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return `${v < 0 ? '-' : ''}${grouped},${d}${opts.suffix === false ? '' : '\u00A0MT'}`;
}
export function formatCompactMZN(value: number): string {
  const a = Math.abs(value);
  const s = a >= 1e6 ? (a / 1e6).toFixed(1) + ' M' : a >= 1e3 ? (a / 1e3).toFixed(0) + ' mil' : a.toFixed(0);
  return (value < 0 ? '-' : '') + s.replace('.', ',');
}
export function parseMZN(input: string): number {
  const n = Number(input.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** NUIT moçambicano: 9 dígitos. */
export const onlyDigits = (s: string) => (s ?? '').replace(/\D/g, '');
export const isValidNUIT = (s: string) => /^\d{9}$/.test(onlyDigits(s));
export const formatNUIT = (s: string) => {
  const d = onlyDigits(s);
  return d.length === 9 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : s;
};
/** Telemóvel MZ: (+258) 8[2-7]XXXXXXX */
export const isValidPhoneMZ = (s: string) => /^(\+?258)?8[2-7]\d{7}$/.test((s ?? '').replace(/[\s-]/g, ''));
export const formatPhoneMZ = (s: string) => {
  const d = (s ?? '').replace(/[\s-]/g, '').replace(/^\+?258/, '');
  return /^8[2-7]\d{7}$/.test(d) ? `+258 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}` : s;
};
export const isValidEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s ?? '');

export const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const monthKey = (iso: string) => maputoDate(iso).slice(0, 7);
export function lastMonths(n: number): { key: string; label: string }[] {
  const [y0, m0] = todayISO().split('-').map(Number);
  const out: { key: string; label: string }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = y0 * 12 + (m0 - 1) - i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    out.push({ key: `${y}-${String(m).padStart(2, '0')}`, label: MONTHS_PT[m - 1] });
  }
  return out;
}
export const formatBytes = (n: number) =>
  n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
