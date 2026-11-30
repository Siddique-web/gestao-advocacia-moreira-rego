import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  URGENCY_LABEL, dashboardMetrics, formatCompactMZN, formatDate, formatMZN, formatTime,
  invoiceStatus, periodRange, useDb, usePermission, type PeriodPreset,
} from '@adv/shared';
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, CHART_COLORS, Card, Empty, urgencyTone } from '../components/ui';

const PILLS: { id: PeriodPreset; label: string }[] = [
  { id: '30d', label: '30 dias' },
  { id: 'trimestre', label: '90 dias' },
  { id: 'mes', label: 'Este mês' },
  { id: 'ano', label: '12 meses' },
];

function Ring({ data, center, caption }: { data: { name: string; value: number }[]; center: string; caption: string }) {
  const slices = data.filter((d) => d.value > 0);
  return (
    <div className="ring">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="name" innerRadius={52} outerRadius={72} paddingAngle={3} stroke="none">
            {slices.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={(v: number) => v} />
        </PieChart>
      </ResponsiveContainer>
      <div className="ring-center"><strong>{center}</strong><span>{caption}</span></div>
    </div>
  );
}

function Rank({ rows }: { rows: { name: string; value: number }[] }) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return (
    <ol className="rank">
      {rows.slice(0, 5).map((r, i) => (
        <li key={r.name}>
          <span><i className="sw" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{r.name}</span>
          <b>{r.value}</b>
          <span className="muted" style={{ width: 36, textAlign: 'right' }}>{Math.round((r.value / total) * 100)}%</span>
        </li>
      ))}
    </ol>
  );
}

export default function Dashboard() {
  const db = useDb();
  const can = usePermission();
  const [period, setPeriod] = useState<PeriodPreset>('30d');
  const m = useMemo(() => dashboardMetrics(db, periodRange(period)), [db, period]);
  const [updated, setUpdated] = useState(new Date());
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } setUpdated(new Date()); }, [db]);
  const showFinance = can('finance');
  const caseName = (id?: string) => db.cases.find((c) => c.id === id)?.number;

  const billing = useMemo(() => {
    let paid = 0, open = 0;
    for (const i of db.invoices) {
      if (invoiceStatus(i) === 'Pago') paid += i.amount; else open += i.amount;
    }
    const rate = paid + open === 0 ? 0 : Math.round((paid / (paid + open)) * 100);
    return { paid, open, rate };
  }, [db.invoices]);

  const areas = useMemo(() => [...m.byArea].sort((a, b) => b.value - a.value), [m.byArea]);
  const areaTotal = areas.reduce((s, a) => s + a.value, 0);
  const topArea = areas[0];
  const taskRate = db.tasks.length ? Math.round((db.tasks.filter((t) => t.status === 'Concluído').length / db.tasks.length) * 100) : 0;
  const tasks = useMemo(() => ['Novo', 'Em Progresso', 'Concluído'].map((name) => ({ name, value: db.tasks.filter((t) => t.status === name).length })), [db.tasks]);
  const openTasks = db.tasks.filter((t) => t.status !== 'Concluído').length;
  const provinces = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of db.clients) map.set(c.province?.trim() || 'Sem província', (map.get(c.province?.trim() || 'Sem província') ?? 0) + 1);
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [db.clients]);
  const hero = showFinance ? billing.rate : taskRate;

  const tiles: { label: string; value: ReactNode; hint: string }[] = [
    { label: 'Casos ativos', value: m.activeCases, hint: `${db.cases.length} no total` },
    { label: 'Clientes ativos', value: m.activeClients, hint: `${db.clients.length} em carteira` },
    showFinance
      ? { label: 'Receita no período', value: formatCompactMZN(m.revenue), hint: formatMZN(m.revenue) }
      : { label: 'Prazos a 7 dias', value: m.urgent.length, hint: 'audiências e prazos' },
    showFinance
      ? { label: 'Saldo líquido', value: formatCompactMZN(m.net), hint: `A receber ${formatCompactMZN(m.pending)}` }
      : { label: 'Tarefas abertas', value: openTasks, hint: `${taskRate}% concluídas` },
  ];

  return (
    <>
      <div className="stats-head">
        <div>
          <h1>Estatísticas do escritório</h1>
          <p className="muted">Moreira Rêgo · Beira · atualizado às {updated.toTimeString().slice(0, 5)}</p>
        </div>
        <div className="pills">
          {PILLS.map((p) => (
            <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>{p.label}</button>
          ))}
        </div>
      </div>

      <div className="stats-top">
        <section className="chart-card">
          <div className="head">
            <div>
              <h3>{showFinance ? 'Receita' : 'Atividade'}</h3>
              <p className="muted">{showFinance ? 'Entradas dos últimos 6 meses' : 'O gráfico financeiro fica reservado a quem gere a faturação'}</p>
            </div>
            <div className="total">{showFinance ? formatCompactMZN(m.revenue) : m.activeCases}</div>
          </div>
          {showFinance ? (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={m.monthly} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="violetFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7b5cff" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#7b5cff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return <div className="tip">{formatCompactMZN(Number(payload[0].value))}<small>{label}</small></div>;
                }} />
                <Area type="monotone" dataKey="receitas" name="Receita" stroke="#7b5cff" strokeWidth={3} fill="url(#violetFill)" dot={false} activeDot={{ r: 5, fill: '#2c2742' }} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <Empty text="Sem série financeira neste perfil." />}
        </section>

        <div className="stats-side">
          <div className="grad">
            <div className="row between"><span className="k">{showFinance ? 'Taxa de cobrança' : 'Tarefas concluídas'}</span><span className="k">{hero >= 70 ? 'saudável' : 'a acompanhar'}</span></div>
            <strong>{hero}%</strong>
            <span className="k">{showFinance ? `${formatMZN(billing.paid)} recebidos · ${formatMZN(billing.open)} em aberto` : `${db.tasks.filter((t) => t.status === 'Concluído').length} de ${db.tasks.length}`}</span>
          </div>
          <div className="tile-grid">
            {tiles.map((t) => (
              <div className="tile" key={t.label}><span>{t.label}</span><b>{t.value}</b><span>{t.hint}</span></div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid g2">
        <Card title="Casos por área">
          {areas.length === 0 ? <Empty text="Sem casos." /> : (
            <div className="split">
              <Rank rows={areas} />
              <Ring data={areas} center={`${areaTotal ? Math.round(((topArea?.value ?? 0) / areaTotal) * 100) : 0}%`} caption={topArea?.name ?? ''} />
            </div>
          )}
        </Card>
        <Card title="Tarefas e prazos" actions={<Link to="/calendario" className="btn ghost small">Calendário</Link>}>
          <div className="split">
            <div>
              {m.urgent.length === 0 ? <Empty text="Sem prazos nos próximos 7 dias." /> : m.urgent.slice(0, 4).map((e) => (
                <div className="list-item" key={e.id}>
                  <div>
                    <strong>{e.title}</strong>
                    <div className="muted">{formatDate(e.startAt)} às {formatTime(e.startAt)}{caseName(e.caseId) ? ` · ${caseName(e.caseId)}` : ''}</div>
                  </div>
                  <Badge tone={urgencyTone(e.urgency)}>{e.days < 0 ? 'Atraso' : e.days === 0 ? 'Hoje' : URGENCY_LABEL[e.urgency]}</Badge>
                </div>
              ))}
            </div>
            <Ring data={tasks} center={`${taskRate}%`} caption="concluídas" />
          </div>
        </Card>
      </div>

      <Card title="Clientes por província">
        {provinces.length === 0 ? <Empty text="Sem clientes." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Província</th><th>Clientes</th></tr></thead>
            <tbody>{provinces.map((p) => <tr key={p.name}><td data-label="Província">{p.name}</td><td data-label="Clientes">{p.value}</td></tr>)}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
