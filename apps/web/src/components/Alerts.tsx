import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { alertPlan, officeAlerts, useDb } from '@adv/shared';
import { readAlertPrefs } from '../alertPrefs';

const SOUNDED = 'adv.alert.sounded';

function playChime() {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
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
  o.onended = () => void ctx.close();
}

async function armDevice(alerts: { id: string; title: string; body: string; when: string }[]) {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return;
  }
  if (Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  reg.active?.postMessage({ type: 'schedule', alerts: alerts.slice(0, 24) });
  navigator.serviceWorker.ready.then((ready) => ready.active?.postMessage({ type: 'schedule', alerts: alerts.slice(0, 24) }));
}

export default function Alerts() {
  const db = useDb();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState(readAlertPrefs);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const sync = () => setPrefs(readAlertPrefs());
    window.addEventListener('adv-alert-prefs', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('adv-alert-prefs', sync); window.removeEventListener('storage', sync); };
  }, []);
  const alerts = useMemo(() => officeAlerts(db, prefs.days), [db, prefs.days]);
  const plan = useMemo(() => alertPlan(db, prefs.days), [db, prefs.days]);
  const ringing = alerts.filter((a) => a.sound);

  useEffect(() => {
    if (!prefs.sound || ringing.length === 0) return;
    let heard: string[] = [];
    try { heard = JSON.parse(sessionStorage.getItem(SOUNDED) || '[]'); } catch { heard = []; }
    const fresh = ringing.filter((a) => !heard.includes(a.id));
    if (fresh.length === 0) return;
    playChime();
    sessionStorage.setItem(SOUNDED, JSON.stringify([...heard, ...fresh.map((a) => a.id)]));
    if ('Notification' in window && Notification.permission === 'granted') {
      for (const a of fresh.slice(0, 3)) new Notification(a.title, { body: a.body, tag: a.id });
    }
  }, [ringing, prefs.sound]);

  useEffect(() => {
    const key = plan.map((a) => a.id + a.when).join('|');
    if (sessionStorage.getItem('adv.alert.armed') === key) return;
    sessionStorage.setItem('adv.alert.armed', key);
    void armDevice(plan);
  }, [plan]);

  return (
    <div className="menu notify">
      <button type="button" className="btn ghost bell" aria-label={`Notificações, ${alerts.length}`} onClick={() => { setOpen((v) => !v); void armDevice(plan); }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4" /></svg>
        {alerts.length > 0 && <span className="bell-count">{alerts.length > 9 ? '9+' : alerts.length}</span>}
      </button>
      {open && (
        <div className="menu-pop notify-pop">
          <strong>Notificações</strong>
          <p className="muted">Alertas quando faltam {prefs.days} dia(s), ou os dias escolhidos em cada prazo. O telemóvel também toca fora da aplicação depois do início de sessão.</p>
          {alerts.length === 0 ? <div className="empty">Nada por cumprir nesta janela.</div> : alerts.slice(0, 12).map((a) => (
            <a key={a.id} href={a.href} onClick={(e) => { e.preventDefault(); setOpen(false); navigate(a.href); }}>
              <span>{a.title}<div className="muted">{a.body}</div></span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
