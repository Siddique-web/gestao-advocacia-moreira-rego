import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { alertPlan, officeAlerts, useDb, type OfficeAlert } from '@adv/shared';
import { readAlertPrefs } from '../alertPrefs';
import { useI18n } from '../i18n';

const SOUNDED = 'adv.alert.sounded';
const READ = 'adv.alert.read';
const FIRED = 'adv.alert.fired';

function loadRead(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(READ) || '[]');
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
  return Notification.permission;
}

async function fireDue(plan: { id: string; title: string; body: string; when: string }[], sound: boolean) {
  const now = Date.now();
  let fired: string[] = [];
  try { fired = JSON.parse(localStorage.getItem(FIRED) || '[]'); } catch { fired = []; }
  const due = plan.filter((a) => {
    const when = new Date(a.when).getTime();
    return Number.isFinite(when) && when <= now && !fired.includes(a.id);
  });
  if (due.length === 0) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    for (const a of due.slice(0, 5)) new Notification(a.title, { body: a.body, tag: a.id });
  }
  const rang = sound ? await playChime() : true;
  if (sound && !rang) return;
  localStorage.setItem(FIRED, JSON.stringify([...fired, ...due.map((a) => a.id)].slice(-200)));
}

export default function Alerts() {
  const db = useDb();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState(readAlertPrefs);
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState(loadRead);
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  const [soundTick, setSoundTick] = useState(0);
  useEffect(() => {
    const sync = () => setPrefs(readAlertPrefs());
    window.addEventListener('adv-alert-prefs', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('adv-alert-prefs', sync); window.removeEventListener('storage', sync); };
  }, []);
  const alerts = useMemo(() => officeAlerts(db, prefs.days, lang), [db, prefs.days, lang]);
  const plan = useMemo(() => alertPlan(db, prefs.days), [db, prefs.days]);
  const read = useMemo(() => new Set(readIds), [readIds]);
  const unread = alerts.filter((a) => !read.has(a.id));
  const seen = alerts.filter((a) => read.has(a.id));
  const ringing = unread.filter((a) => a.sound);

  function markRead(id: string) {
    setReadIds((prev) => {
      const next = [...new Set([...prev, id])].filter((x) => alerts.some((a) => a.id === x));
      localStorage.setItem(READ, JSON.stringify(next));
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
    if (!prefs.sound || ringing.length === 0) return;
    let heard: string[] = [];
    try { heard = JSON.parse(sessionStorage.getItem(SOUNDED) || '[]'); } catch { heard = []; }
    const fresh = ringing.filter((a) => !heard.includes(a.id));
    if (fresh.length === 0) return;
    void playChime().then((rang) => {
      if (!rang) return;
      sessionStorage.setItem(SOUNDED, JSON.stringify([...heard, ...fresh.map((a) => a.id)]));
      if ('Notification' in window && Notification.permission === 'granted') {
        for (const a of fresh.slice(0, 3)) new Notification(a.title, { body: a.body, tag: a.id });
      }
    });
  }, [ringing, prefs.sound, soundTick]);

  useEffect(() => {
    const key = plan.map((a) => a.id + a.when).join('|');
    if (sessionStorage.getItem('adv.alert.armed') !== key) {
      sessionStorage.setItem('adv.alert.armed', key);
      void armDevice(plan).then((next) => { if (next) setPerm(next); });
    }
    void fireDue(plan, prefs.sound);
    const timer = window.setInterval(() => { void fireDue(plan, prefs.sound); }, 30000);
    const wake = () => { void unlockAudio().then(() => { void fireDue(plan, prefs.sound); setSoundTick((n) => n + 1); }); };
    const next = plan.map((a) => new Date(a.when).getTime()).filter((t) => t > Date.now()).sort((a, b) => a - b)[0];
    const soon = next && next - Date.now() < 86400000 ? window.setTimeout(() => { void fireDue(plan, prefs.sound); }, next - Date.now() + 400) : 0;
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.clearInterval(timer);
      if (soon) window.clearTimeout(soon);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [plan, prefs.sound]);

  return (
    <div className="menu notify" ref={box}>
      <button type="button" className="btn ghost bell" aria-label={`Notificações, ${unread.length} por ler`} aria-expanded={open} onClick={() => { setOpen((v) => !v); void armDevice(plan, true).then((next) => { if (next) setPerm(next); }); }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4" /></svg>
        {unread.length > 0 && <span className="bell-count">{unread.length}</span>}
      </button>
      {open && (
        <div className="menu-pop notify-pop">
          <strong>Notificações</strong>
          <p className="muted">Alertas quando faltam {prefs.days.join(', ')} dia(s), ou os dias escolhidos em cada prazo. O aviso toca às 08:00, hora de Beira.</p>
          {perm !== 'granted' && (
            <button type="button" className="btn small" onClick={() => { void armDevice(plan, true).then((next) => { if (next) setPerm(next); }); }}>
              Permitir avisos neste aparelho
            </button>
          )}
          {perm === 'denied' && <p className="muted">Os avisos estão bloqueados neste navegador. A lista do sino continua a mostrar o que está programado.</p>}
          {unread.length === 0 ? <div className="empty">Nada por ler.</div> : unread.map((a) => (
            <AlertRow key={a.id} alert={a} onOpen={() => { markRead(a.id); setOpen(false); navigate(a.href); }} action={<button type="button" className="btn ghost small" onClick={() => markRead(a.id)}>Lida</button>} />
          ))}
          {seen.length > 0 && (
            <div className="notify-read">
              <div className="notify-split">Lidas</div>
              {seen.map((a) => <AlertRow key={a.id} alert={a} onOpen={() => { setOpen(false); navigate(a.href); }} />)}
            </div>
          )}
        </div>
      )}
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
