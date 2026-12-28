import { lazy, Suspense, useEffect, type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAppState, usePermission, useStore, type Resource } from '@adv/shared';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { useI18n } from './i18n';

const Clients = lazy(() => import('./pages/Clients'));
const Cases = lazy(() => import('./pages/Cases'));
const Tasks = lazy(() => import('./pages/Tasks'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Documents = lazy(() => import('./pages/Documents'));
const Finance = lazy(() => import('./pages/Finance'));
const Team = lazy(() => import('./pages/Team'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const ClientReport = lazy(() => import('./pages/ClientReport'));
const Provision = lazy(() => import('./pages/Provision'));

function Guard({ res, children }: { res: Resource; children: ReactElement }) {
  const can = usePermission();
  return can(res) ? children : <Navigate to="/" replace />;
}

function Later({ children }: { children: ReactElement }) {
  const { t } = useI18n();
  return <Suspense fallback={<p className="muted">{t('opening')}</p>}>{children}</Suspense>;
}

export default function App() {
  const store = useStore();
  const { status } = useAppState();
  useEffect(() => { void store.init(); }, [store]);
  useEffect(() => {
    if (status !== 'ready' || store.provider.mode !== 'cloud') return;
    const pull = () => { void store.refresh().catch(() => undefined); };
    const timer = window.setInterval(pull, 15000);
    const wake = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', pull);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', pull);
    };
  }, [status, store]);

  if (status !== 'ready') return <Login />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Guard res="dashboard"><Dashboard /></Guard>} />
        <Route path="clientes" element={<Later><Guard res="clients"><Clients /></Guard></Later>} />
        <Route path="casos" element={<Later><Guard res="cases"><Cases /></Guard></Later>} />
        <Route path="tarefas" element={<Later><Guard res="tasks"><Tasks /></Guard></Later>} />
        <Route path="calendario" element={<Later><Guard res="calendar"><CalendarPage /></Guard></Later>} />
        <Route path="documentos" element={<Later><Guard res="documents"><Documents /></Guard></Later>} />
        <Route path="financeiro" element={<Later><Guard res="finance"><Finance /></Guard></Later>} />
        <Route path="provisao" element={<Later><Guard res="provision"><Provision /></Guard></Later>} />
        <Route path="equipa" element={<Later><Guard res="team"><Team /></Guard></Later>} />
        <Route path="relatorios" element={<Later><Guard res="reports"><Reports /></Guard></Later>} />
        <Route path="configuracoes" element={<Later><Settings /></Later>} />
        <Route path="relatorio/:clientId" element={<Later><Guard res="clients"><ClientReport /></Guard></Later>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
