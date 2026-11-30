import { useEffect, type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAppState, usePermission, useStore, type Resource } from '@adv/shared';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Clients from './pages/Clients';
import Cases from './pages/Cases';
import Tasks from './pages/Tasks';
import CalendarPage from './pages/Calendar';
import Documents from './pages/Documents';
import Finance from './pages/Finance';
import Team from './pages/Team';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import ClientReport from './pages/ClientReport';

function Guard({ res, children }: { res: Resource; children: ReactElement }) {
  const can = usePermission();
  return can(res) ? children : <Navigate to="/" replace />;
}

export default function App() {
  const store = useStore();
  const { status } = useAppState();
  useEffect(() => { void store.init(); }, [store]);

  if (status === 'loading') {
    return (
      <div className="splash">
        <img src="/logo.png" alt="Moreira Rêgo Advogado" />
        <span>A carregar…</span>
      </div>
    );
  }
  if (status === 'signedOut') return <Login />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Guard res="dashboard"><Dashboard /></Guard>} />
        <Route path="clientes" element={<Guard res="clients"><Clients /></Guard>} />
        <Route path="casos" element={<Guard res="cases"><Cases /></Guard>} />
        <Route path="tarefas" element={<Guard res="tasks"><Tasks /></Guard>} />
        <Route path="calendario" element={<Guard res="calendar"><CalendarPage /></Guard>} />
        <Route path="documentos" element={<Guard res="documents"><Documents /></Guard>} />
        <Route path="financeiro" element={<Guard res="finance"><Finance /></Guard>} />
        <Route path="equipa" element={<Guard res="team"><Team /></Guard>} />
        <Route path="relatorios" element={<Guard res="reports"><Reports /></Guard>} />
        <Route path="configuracoes" element={<Settings />} />
        <Route path="relatorio/:clientId" element={<Guard res="clients"><ClientReport /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
