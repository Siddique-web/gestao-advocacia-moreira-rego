import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_LABEL, normalize, useAppState, useDb, usePermission, useStore, type Resource } from '@adv/shared';
import { provider } from '../provider';
import Alerts from './Alerts';
import { LanguageButton, useI18n, type CopyKey } from '../i18n';

const NAV: { to: string; label: CopyKey; res: Resource; icon: string }[] = [
  { to: '/', label: 'nav_panel', res: 'dashboard', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { to: '/clientes', label: 'nav_clients', res: 'clients', icon: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6' },
  { to: '/casos', label: 'nav_cases', res: 'cases', icon: 'M4 7h16v12H4zM8 7V5h8v2' },
  { to: '/tarefas', label: 'nav_tasks', res: 'tasks', icon: 'M9 11l2 2 4-4M4 6h16v14H4z' },
  { to: '/calendario', label: 'nav_calendar', res: 'calendar', icon: 'M5 5h14v16H5zM8 3v4M16 3v4M5 10h14' },
  { to: '/documentos', label: 'nav_documents', res: 'documents', icon: 'M7 3h7l5 5v13H7zM14 3v5h5' },
  { to: '/financeiro', label: 'nav_finance', res: 'finance', icon: 'M12 3v18M16 7H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H8' },
  { to: '/provisao', label: 'nav_provision', res: 'provision', icon: 'M3 7h18v12H3zM3 11h18M7 15h4' },
  { to: '/equipa', label: 'nav_team', res: 'team', icon: 'M16 21v-2a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v2M9.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 8a2.5 2.5 0 1 0 0-5M21 21v-2a3 3 0 0 0-2-2.8' },
  { to: '/relatorios', label: 'nav_reports', res: 'reports', icon: 'M4 19V5M4 19h16M8 16v-5M12 16V8M16 16v-3' },
];

const CREATE: { to: string; label: CopyKey; res: Resource }[] = [
  { to: '/clientes', label: 'kind_client', res: 'clients' },
  { to: '/casos', label: 'kind_case', res: 'cases' },
  { to: '/tarefas', label: 'kind_task', res: 'tasks' },
  { to: '/calendario', label: 'kind_deadline', res: 'calendar' },
  { to: '/documentos', label: 'kind_doc', res: 'documents' },
  { to: '/financeiro', label: 'kind_invoice', res: 'finance' },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function SearchBox() {
  const db = useDb();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const n = normalize(q.trim());
    if (n.length < 2) return [];
    const clients = db.clients.filter((c) => normalize(c.name).includes(n) || c.nuit.includes(n.replace(/\s/g, ''))).slice(0, 4)
      .map((c) => ({ to: '/clientes', kind: t('kind_client'), label: c.name, hint: c.nuit }));
    const cases = db.cases.filter((c) => normalize(c.number).includes(n) || normalize(c.court).includes(n) || normalize(c.area).includes(n)).slice(0, 4)
      .map((c) => ({ to: '/casos', kind: t('kind_case'), label: c.number, hint: c.area }));
    const tasks = db.tasks.filter((task) => normalize(task.title).includes(n)).slice(0, 3)
      .map((task) => ({ to: '/tarefas', kind: t('kind_task'), label: task.title, hint: task.status }));
    return [...cases, ...clients, ...tasks].slice(0, 8);
  }, [db, q, t]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="search" ref={box}>
      <span className="search-icon"><Icon d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" /></span>
      <input
        placeholder={t('search')}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) { navigate(results[0].to); setOpen(false); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && q.trim().length >= 2 && (
        <div className="search-pop">
          {results.length === 0 ? <div className="empty">{t('none')}</div> : results.map((r) => (
            <a key={r.kind + r.label} href={r.to} onClick={(e) => { e.preventDefault(); navigate(r.to); setOpen(false); setQ(''); }}>
              <span>{r.label}<div className="muted">{r.hint}</div></span>
              <small>{r.kind}</small>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { session } = useAppState();
  const store = useStore();
  const can = usePermission();
  const { t, lang } = useI18n();
  const { pathname } = useLocation();
  const lock = pathname === '/calendario';
  const [novo, setNovo] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const creates = CREATE.filter((c) => can(c.res, 'create'));
  useEffect(() => { setNavOpen(false); }, [pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setNovo(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => {
    document.body.style.overflow = navOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [navOpen]);

  return (
    <div className={(lock ? 'shell shell-lock' : 'shell') + (navOpen ? ' nav-open' : '')}>
      <button
        type="button"
        className="nav-toggle"
        aria-label={navOpen ? t('close_menu') : t('open_menu')}
        aria-expanded={navOpen}
        aria-controls="nav-principal"
        onClick={() => setNavOpen((v) => !v)}
      >
        <span className="burger" aria-hidden="true"><i /><i /><i /></span>
      </button>
      <button type="button" className="nav-backdrop" aria-label={t('close_menu')} tabIndex={navOpen ? 0 : -1} onClick={() => setNavOpen(false)} />
      <aside className="sidebar" id="nav-principal">
        <div className="brand">
          <img className="brand-logo" src="/logo.png" alt="Moreira Rêgo Advogado" />
        </div>
        <nav>
          {NAV.filter((n) => can(n.res)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')} onClick={() => setNavOpen(false)}>
              <Icon d={n.icon} />{t(n.label)}
            </NavLink>
          ))}
          <NavLink to="/configuracoes" className={({ isActive }) => (isActive ? 'active' : '')} onClick={() => setNavOpen(false)}>
            <Icon d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a7.8 7.8 0 0 0 .1-2l2-1.2-2-3.4-2.3.6a8 8 0 0 0-1.7-1L15 5h-4l-.5 2.9a8 8 0 0 0-1.7 1L6.5 8.4l-2 3.4L6.5 13a7.8 7.8 0 0 0 .1 2l-2 1.2 2 3.4 2.3-.6a8 8 0 0 0 1.7 1L11 22h4l.5-2.9a8 8 0 0 0 1.7-1l2.3.6 2-3.4z" />
            {t('nav_settings')}
          </NavLink>
        </nav>
        <div className="sidebar-foot">
          <div className="user">
            <div className="avatar">{session?.avatarUrl ? <img src={session.avatarUrl} alt="" /> : session?.name.charAt(0)}</div>
            <div><strong>{session?.name}</strong><small>{session && (lang === 'en' ? { administrador: 'Administrator', advogado: 'Lawyer', estagiario: 'Trainee', administrativo: 'Office staff' }[session.role] : ROLE_LABEL[session.role])}</small></div>
          </div>
          <div className="row gap between">
            <span className={'mode ' + provider.mode}>{provider.mode === 'demo' ? t('demo') : t('cloud')}</span>
            <button className="btn ghost small" onClick={() => store.signOut()}>{t('out')}</button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <div className="canvas">
        <header className="topbar">
          <SearchBox />
          <LanguageButton />
          <span className={'mode ' + provider.mode}>{provider.mode === 'demo' ? t('demo_short') : t('cloud')}</span>
          {creates.length > 0 && (
            <div className="menu" ref={menu}>
              <button className="btn gold" onClick={() => setNovo((v) => !v)}>{t('new')}</button>
              {novo && (
                <div className="menu-pop">
                  {creates.map((c) => <NavLink key={c.to} to={c.to} onClick={() => setNovo(false)}>{t(c.label)}</NavLink>)}
                </div>
              )}
            </div>
          )}
          <Alerts />
          <div className="top-user">
            <div className="avatar">{session?.avatarUrl ? <img src={session.avatarUrl} alt="" /> : session?.name.charAt(0)}</div>
            <div>{session?.name.split(' ')[0]}<small>{session && ROLE_LABEL[session.role]}</small></div>
          </div>
        </header>
        <main className="content"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
