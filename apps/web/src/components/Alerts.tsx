import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { activityNotice, alertPlan, formatDateTime, maputoDate, officeAlerts, useDb, useSession, type OfficeAlert } from '@adv/shared';
import { prefsFromMember, readAlertPrefs, writeAlertPrefs } from '../alertPrefs';
import { enableOfficePush, pushTeamUpdate, showOfficeNotice } from '../push';
import { useI18n } from '../i18n';

const READ = 'adv.alert.read';
const READ_TEAM = 'adv.activity.read';
const STOPPED = 'adv.alert.stopped';
const PUSHED = 'adv.activity.pushed';

function loadIds(key: string): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

let audio: AudioContext | null = null;

function audioContext() {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audio) audio = new Ctx();
  return audio;
}

async function unlockAudio() {
  const ctx = audioContext();
  if (ctx?.state === 'suspended') {
    try { await ctx.resume(); } catch { /* o toque volta a tentar no próximo gesto */ }
  }
}

async function playChime() {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch { return false; }
  }
  if (ctx.state !== 'running') return false;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(880, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.28);
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
  o.connect(g); g.connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.72);
  return true;
}

let alarmTimer: number | null = null;

function stopAlarmSound() {
  if (alarmTimer != null) window.clearInterval(alarmTimer);
  alarmTimer = null;
}

function beepAlarm(ctx: AudioContext) {
  const start = ctx.currentTime;
  [880, 660, 880, 990].forEach((freq, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    const at = start + index * 0.28;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.32, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.24);
  });
}

async function startAlarmSound() {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch { return false; }
  }
  if (ctx.state !== 'running') return false;
  if (alarmTimer != null) return true;
  beepAlarm(ctx);
  alarmTimer = window.setInterval(() => {
    if (ctx.state === 'running') beepAlarm(ctx);
  }, 1400);
  return true;
}

function stoppedToday(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STOPPED) || '{}') as { day?: string; ids?: string[] };
    return raw.day === maputoDate() && Array.isArray(raw.ids) ? raw.ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function armDevice(alerts: { id: string; title: string; body: string; when: string }[], ask = false) {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return Notification.permission;
  if (ask && Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission !== 'granted') return Notification.permission;
  const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  const payload = [...alerts].sort((a, b) => a.when.localeCompare(b.when)).slice(0, 120);
  reg.active?.postMessage({ type: 'schedule', alerts: payload });
  const ready = await navigator.serviceWorker.ready;
  ready.active?.postMessage({ type: 'schedule', alerts: payload });
  ready.active?.postMessage({ type: 'flush' });
  const periodic = ready as ServiceWorkerRegistration & { periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> } };
  try { await periodic.periodicSync?.register('adv-alerts', { minInterval: 15 * 60 * 1000 }); } catch { /* o navegador pode não acordar sozinho */ }
  await enableOfficePush().catch(() => false);
  return Notification.permission;
}

async function closeAlarmNotices(ids: string[]) {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  const notes = await reg.getNotifications();
  for (const note of notes) {
    if (ids.some((id) => note.tag === id || note.tag === `alarm:${id}` || note.tag.startsWith(`${id}:`))) note.close();
  }
}

export default function Alerts() {
  const db = useDb();
  const me = useSession();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const primed = useRef(false);
  const known = useRef<Set<string>>(new Set());
  const [prefs, setPrefs] = useState(readAlertPrefs);
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => loadIds(READ));
  const [readTeam, setReadTeam] = useState(() => loadIds(READ_TEAM));
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  const [stopped, setStopped] = useState(stoppedToday);
  const [soundTick, setSoundTick] = useState(0);
  const announced = useRef<Set<string>>(new Set());
  useEffect(() => {
    const sync = () => setPrefs(readAlertPrefs());
    window.addEventListener('adv-alert-prefs', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('adv-alert-prefs', sync); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    const next = prefsFromMember(me?.alertDays, me?.alertSound);
    if (!next) return;
    setPrefs(writeAlertPrefs(next));
  }, [me?.alertDays, me?.alertSound]);
  const alerts = useMemo(() => officeAlerts(db, prefs.days, lang), [db, prefs.days, lang]);
  const plan = useMemo(() => alertPlan(db, prefs.days), [db, prefs.days]);
  const team = useMemo(() => [...db.activity]
    .filter((a) => a.authorId && a.authorId !== me?.id)
    .filter((a) => a.entity !== 'invoices' || me?.role === 'administrador' || me?.role === 'advogado' || me?.role === 'administrativo')
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 40), [db.activity, me?.id, me?.role]);
  const read = useMemo(() => new Set(readIds), [readIds]);
  const readTeamSet = useMemo(() => new Set(readTeam), [readTeam]);
  const unread = alerts.filter((a) => !read.has(a.id));
  const seen = alerts.filter((a) => read.has(a.id));
  const unreadTeam = team.filter((a) => !readTeamSet.has(a.id));
  const seenTeam = team.filter((a) => readTeamSet.has(a.id));
  const ringing = unread.filter((a) => a.sound && !stopped.includes(a.id));
  const count = unread.length + unreadTeam.length;
  const alarmKey = ringing.map((a) => a.id).join('|');

  function silenceAlarm() {
    const ids = ringing.map((a) => a.id);
    const next = [...new Set([...stoppedToday(), ...ids])];
    localStorage.setItem(STOPPED, JSON.stringify({ day: maputoDate(), ids: next }));
    setStopped(next);
    stopAlarmSound();
    void closeAlarmNotices(ids);
  }

  function markRead(id: string) {
    setReadIds((prev) => {
      const next = [...new Set([...prev, id])].slice(-300);
      localStorage.setItem(READ, JSON.stringify(next));
      return next;
    });
  }

  function markTeam(id: string) {
    setReadTeam((prev) => {
      const next = [...new Set([...prev, id])].slice(-300);
      localStorage.setItem(READ_TEAM, JSON.stringify(next));
      return next;
    });
  }

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (count > 0) void nav.setAppBadge?.(count);
    else void nav.clearAppBadge?.();
  }, [count]);

  useEffect(() => {
    const ids = db.activity.map((a) => a.id);
    if (!primed.current) {
      primed.current = true;
      known.current = new Set(ids);
      return;
    }
    const fresh = db.activity.filter((a) => !known.current.has(a.id));
    known.current = new Set([...known.current, ...ids]);
    const mine = fresh.filter((a) => a.authorId === me?.id);
    const others = fresh.filter((a) => a.authorId && a.authorId !== me?.id);
    let pushed: string[] = [];
    try { pushed = JSON.parse(sessionStorage.getItem(PUSHED) || '[]'); } catch { pushed = []; }
    for (const row of mine) {
      if (pushed.includes(row.id)) continue;
      pushed.push(row.id);
      void pushTeamUpdate(row.id);
    }
    sessionStorage.setItem(PUSHED, JSON.stringify(pushed.slice(-80)));
    if (others.length === 0) return;
    if (prefs.sound) void playChime();
    for (const row of others.slice(0, 4)) {
      const note = activityNotice(db, row, lang);
      void showOfficeNotice(note.title, note.body, `act:${row.id}`, note.href);
    }
  }, [db, lang, me?.id, prefs.sound]);

  useEffect(() => {
    if (!prefs.sound || ringing.length === 0) {
      stopAlarmSound();
      return;
    }
    void startAlarmSound();
    for (const alert of ringing.slice(0, 4)) {
      if (announced.current.has(alert.id)) continue;
      announced.current.add(alert.id);
      void showOfficeNotice(alert.title, alert.body, `alarm:${alert.id}`, alert.href);
    }
  }, [alarmKey, prefs.sound, soundTick]);

  useEffect(() => {
    const key = plan.map((a) => a.id + a.when).join('|');
    if (sessionStorage.getItem('adv.alert.armed') !== key) {
      sessionStorage.setItem('adv.alert.armed', key);
      void armDevice(plan).then((next) => { if (next) setPerm(next); });
    }
    const wake = () => { void unlockAudio().then(() => { setSoundTick((n) => n + 1); }); };
    const timer = window.setInterval(() => { setSoundTick((n) => n + 1); }, 30000);
    const next = plan.map((a) => new Date(a.when).getTime()).filter((t) => t > Date.now()).sort((a, b) => a - b)[0];
    const soon = next && next - Date.now() < 86400000 ? window.setTimeout(() => { setSoundTick((n) => n + 1); }, next - Date.now() + 400) : 0;
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.clearInterval(timer);
      if (soon) window.clearTimeout(soon);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [plan]);

  return (
    <>
    {prefs.sound && ringing.length > 0 && (
      <div className="alarm-screen" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title">
        <div className="alarm-card">
          <h2 id="alarm-title">{lang === 'en' ? 'Alarm' : 'Alarme'}</h2>
          <p className="muted">{lang === 'en' ? 'This alarm keeps sounding until you turn it off.' : 'Este alarme continua a tocar até o desligar.'}</p>
          {ringing.map((alert) => (
            <div className="alarm-item" key={alert.id}>
              <strong>{alert.title}</strong>
              <div>{alert.body}</div>
            </div>
          ))}
          <div className="form-actions">
            <button type="button" className="btn" onClick={silenceAlarm}>{lang === 'en' ? 'Turn off alarm' : 'Desligar alarme'}</button>
          </div>
        </div>
      </div>
    )}
    <div className="menu notify" ref={box}>
      <button type="button" className="btn ghost bell" aria-label={`Notificações, ${count} por ler`} aria-expanded={open} onClick={() => { setOpen((v) => !v); void armDevice(plan, true).then((next) => { if (next) setPerm(next); }); }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4" /></svg>
        {count > 0 && <span className="bell-count">{count}</span>}
      </button>
      {open && (
        <div className="menu-pop notify-pop">
          <strong>Notificações{count > 0 ? ` · ${count}` : ''}</strong>
          <p className="muted">Cada alteração da equipa entra aqui com o nome, o que foi feito e a hora. Os prazos avisam nos dias que escolheu. O alarme toca às 08:00, hora de Beira, mesmo com o site fechado, depois de permitir os avisos neste aparelho.</p>
          {perm !== 'granted' && (
            <button type="button" className="btn small" onClick={() => { void armDevice(plan, true).then((next) => { if (next) setPerm(next); }); }}>
              Permitir avisos neste aparelho
            </button>
          )}
          {perm === 'denied' && <p className="muted">Os avisos estão bloqueados neste navegador. A lista do sino continua a mostrar o que está programado.</p>}
          {unreadTeam.length > 0 && <div className="notify-split">Actualizações da equipa</div>}
          {unreadTeam.map((a) => (
            <TeamRow key={a.id} dbName={activityNotice(db, a, lang)} at={a.at} onOpen={() => { markTeam(a.id); setOpen(false); navigate(activityNotice(db, a, lang).href); }} action={<button type="button" className="btn ghost small" onClick={() => markTeam(a.id)}>Lida</button>} />
          ))}
          {unread.length === 0 && unreadTeam.length === 0 ? <div className="empty">Nada por ler.</div> : unread.map((a) => (
            <AlertRow key={a.id} alert={a} onOpen={() => { markRead(a.id); setOpen(false); navigate(a.href); }} action={<button type="button" className="btn ghost small" onClick={() => markRead(a.id)}>Lida</button>} />
          ))}
          {(seenTeam.length > 0 || seen.length > 0) && (
            <div className="notify-read">
              <div className="notify-split">Lidas</div>
              {seenTeam.map((a) => <TeamRow key={a.id} dbName={activityNotice(db, a, lang)} at={a.at} onOpen={() => { setOpen(false); navigate(activityNotice(db, a, lang).href); }} />)}
              {seen.map((a) => <AlertRow key={a.id} alert={a} onOpen={() => { setOpen(false); navigate(a.href); }} />)}
            </div>
          )}
        </div>
      )}
    </div>
    </>
  );
}

function TeamRow({ dbName, at, onOpen, action }: { dbName: { title: string; body: string; href: string }; at: string; onOpen: () => void; action?: ReactNode }) {
  return (
    <div className="notify-item">
      <a href={dbName.href} onClick={(e) => { e.preventDefault(); onOpen(); }}>
        <span>{dbName.title}<div className="muted">{dbName.body}</div><div className="muted">{formatDateTime(at)}</div></span>
      </a>
      {action}
    </div>
  );
}

function AlertRow({ alert, onOpen, action }: { alert: OfficeAlert; onOpen: () => void; action?: ReactNode }) {
  return (
    <div className="notify-item">
      <a href={alert.href} onClick={(e) => { e.preventDefault(); onOpen(); }}>
        <span>{alert.title}<div className="muted">{alert.body}</div></span>
      </a>
      {action}
    </div>
  );
}
