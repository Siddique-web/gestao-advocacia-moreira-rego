import { useMemo, useState } from 'react';
import { PERIOD_LABEL, formatCompactMZN, formatMZN, periodRange, reportData, useDb, type PeriodPreset } from '@adv/shared';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_COLORS, Card, Empty, PageHeader, Stat } from '../components/ui';
import { exportExcel, exportPdf, type DocSection } from '../exportDoc';
import { useI18n } from '../i18n';
import { staffSections } from '../staffReport';

export default function Reports() {
  const db = useDb();
  const { t, lang } = useI18n();
  const [period, setPeriod] = useState<PeriodPreset>('ano');
  const r = useMemo(() => reportData(db, periodRange(period)), [db, period]);
  const pie = (data: { name: string; value: number }[]) => (
    <ResponsiveContainer width="100%" height={250}><PieChart><Pie data={data} dataKey="value" nameKey="name" outerRadius={85} label={(e) => e.value}>{data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer>);

  const sections = (): DocSection[] => [
    { heading: 'Resumo', rows: [['Indicador', 'Valor'], ['Taxa de conclusão de tarefas (%)', r.taskCompletionRate], ['Receita no período (MZN)', r.revenueByMember.reduce((s, x) => s + x.value, 0)], ['Casos ativos', db.cases.filter((c) => c.status !== 'Encerrado').length]] },
    { heading: 'Receita por membro', rows: [['Membro', 'Receita (MZN)'], ...r.revenueByMember.map((x) => [x.name, x.value] as (string | number)[])] },
    { heading: 'Casos por área', rows: [['Área', 'Casos'], ...r.casesByArea.map((x) => [x.name, x.value] as (string | number)[])] },
    { heading: 'Casos por estado', rows: [['Estado', 'Casos'], ...r.casesByStatus.map((x) => [x.name, x.value] as (string | number)[])] },
    { heading: 'Tarefas por coluna', rows: [['Coluna', 'Tarefas'], ...r.tasksByStatus.map((x) => [x.name, x.value] as (string | number)[])] },
    { heading: 'Tarefas por prioridade', rows: [['Prioridade', 'Tarefas'], ...r.tasksByPriority.map((x) => [x.name, x.value] as (string | number)[])] },
    { heading: 'Carga de trabalho', rows: [['Membro', 'Casos ativos', 'Casos total', 'Tarefas abertas'], ...r.load.map((l) => [l.member.name, l.activeCases, l.totalCases, l.openTasks] as (string | number)[])] },
  ];

  return (
    <>
      <PageHeader title={t('rep_title')} subtitle={t('rep_sub')}
        actions={<>
          <select className="input" value={period} onChange={(e) => setPeriod(e.target.value as PeriodPreset)}>{(Object.keys(PERIOD_LABEL) as PeriodPreset[]).map((p) => <option key={p} value={p}>{PERIOD_LABEL[p]}</option>)}</select>
          <button type="button" className="btn ghost" onClick={() => void exportPdf(`Relatório do escritório · ${PERIOD_LABEL[period]}`, sections())}>PDF</button>
          <button className="btn" onClick={() => exportExcel('relatorio-escritorio.xls', `Relatório do escritório · ${PERIOD_LABEL[period]}`, sections())}>Excel</button>
          <button type="button" className="btn ghost" onClick={() => { const r = staffSections(db, lang); void exportPdf(r.title, r.sections, lang); }}>PDF {t('staff')}</button>
          <button className="btn" onClick={() => { const r = staffSections(db, lang); void exportExcel('desempenho-equipa.xls', r.title, r.sections, lang); }}>Excel {t('staff')}</button>
        </>} />
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <Stat label="Taxa de conclusão de tarefas" value={`${r.taskCompletionRate}%`} tone="green" hint={`${db.tasks.filter((t) => t.status === 'Concluído').length} de ${db.tasks.length}`} />
        <Stat label="Receita total no período" value={formatMZN(r.revenueByMember.reduce((s, x) => s + x.value, 0))} />
        <Stat label="Casos ativos" value={db.cases.filter((c) => c.status !== 'Encerrado').length} />
      </div>
      <div className="grid g2">
        <Card title="Receita por membro / advogado">
          {r.revenueByMember.length === 0 ? <Empty text="Sem receitas no período." /> : <ResponsiveContainer width="100%" height={250}><BarChart data={r.revenueByMember} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tickFormatter={formatCompactMZN} /><YAxis type="category" dataKey="name" width={130} /><Tooltip formatter={(v: number) => formatMZN(v)} /><Bar dataKey="value" name="Receita" fill="#7b5cff" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer>}
        </Card>
        <Card title="Tarefas por coluna">{pie(r.tasksByStatus)}</Card>
        <Card title="Tarefas por prioridade"><ResponsiveContainer width="100%" height={250}><BarChart data={r.tasksByPriority}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Tarefas" fill="#49b4ff" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></Card>
        <Card title="Casos por área do direito">{pie(r.casesByArea)}</Card>
        <Card title="Casos por estado"><ResponsiveContainer width="100%" height={250}><BarChart data={r.casesByStatus}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Casos" fill="#c084fc" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></Card>
        <Card title="Carga de trabalho por membro">
          <div className="table-wrap"><table className="cards"><thead><tr><th>Membro</th><th>Casos ativos</th><th>Total</th><th>Tarefas</th></tr></thead><tbody>{r.load.map((l) => <tr key={l.member.id}><td data-label="Membro">{l.member.name}</td><td data-label="Casos ativos">{l.activeCases}</td><td data-label="Total">{l.totalCases}</td><td data-label="Tarefas">{l.openTasks}</td></tr>)}</tbody></table></div>
        </Card>
      </div>
    </>
  );
}
