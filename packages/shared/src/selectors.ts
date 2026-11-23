import type { Database, Invoice, InvoiceStatus, CalendarEvent, Priority } from './types';
import { AREAS, CASE_STATUSES, PRIORITIES, TASK_STATUSES } from './types';
import { addDays, daysUntil, lastMonths, maputoDate, monthKey, todayISO } from './format';

export type PeriodPreset = 'mes' | '30d' | 'trimestre' | 'ano' | 'tudo';
export const PERIOD_LABEL: Record<PeriodPreset, string> = {
  mes: 'Este mês', '30d': 'Últimos 30 dias', trimestre: 'Últimos 90 dias', ano: 'Este ano', tudo: 'Todo o período',
};
export interface Range { from: string; to: string }

export function periodRange(p: PeriodPreset): Range {
  const t = todayISO();
  switch (p) {
    case 'mes': return { from: t.slice(0, 8) + '01', to: t };
    case '30d': return { from: addDays(t, -29), to: t };
    case 'trimestre': return { from: addDays(t, -89), to: t };
    case 'ano': return { from: t.slice(0, 5) + '01-01', to: t };
    default: return { from: '0000-01-01', to: '9999-12-31' };
  }
}
const inRange = (d: string, r: Range) => { const x = maputoDate(d); return x >= r.from && x <= r.to; };

export function invoiceStatus(i: Invoice): InvoiceStatus {
  if (i.status === 'Pago') return 'Pago';
  return i.dueDate < todayISO() ? 'Vencido' : 'Pendente de Pagamento';
}

export type Urgency = 'vencido' | 'hoje' | 'urgente' | 'proximo' | 'normal';
export function urgencyOf(days: number): Urgency {
  return days < 0 ? 'vencido' : days === 0 ? 'hoje' : days <= 3 ? 'urgente' : days <= 7 ? 'proximo' : 'normal';
}
export const URGENCY_LABEL: Record<Urgency, string> = {
  vencido: 'Vencido', hoje: 'Hoje', urgente: 'Urgente', proximo: 'Próximo', normal: 'Agendado',
};

export type UrgentEvent = CalendarEvent & { days: number; urgency: Urgency };
export function urgentDeadlines(db: Database, withinDays = 7): UrgentEvent[] {
  return db.events
    .filter((e) => !e.done && e.type !== 'Reunião' && daysUntil(e.startAt) <= withinDays)
    .map((e) => { const days = daysUntil(e.startAt); return { ...e, days, urgency: urgencyOf(days) }; })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

export function countBy<T>(list: T[], key: (t: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of list) { const k = key(x); out[k] = (out[k] ?? 0) + 1; }
  return out;
}

export function monthlySeries(db: Database, n = 6) {
  return lastMonths(n).map(({ key, label }) => {
    let receitas = 0, despesas = 0;
    for (const t of db.transactions) {
      if (monthKey(t.date) !== key) continue;
      if (t.type === 'receita') receitas += t.amount; else despesas += t.amount;
    }
    return { key, label, receitas, despesas, saldo: receitas - despesas };
  });
}

export const casesByArea = (db: Database) =>
  AREAS.map((a) => ({ name: a, value: db.cases.filter((c) => c.area === a).length })).filter((x) => x.value > 0);
export const casesByStatus = (db: Database) =>
  CASE_STATUSES.map((s) => ({ name: s, value: db.cases.filter((c) => c.status === s).length }));

export function dashboardMetrics(db: Database, range: Range) {
  const tx = db.transactions.filter((t) => inRange(t.date, range));
  const revenue = tx.filter((t) => t.type === 'receita').reduce((s, t) => s + t.amount, 0);
  const expenses = tx.filter((t) => t.type === 'despesa').reduce((s, t) => s + t.amount, 0);
  const pending = db.invoices.filter((i) => invoiceStatus(i) !== 'Pago').reduce((s, i) => s + i.amount, 0);
  const overdue = db.invoices.filter((i) => invoiceStatus(i) === 'Vencido').length;
  return {
    activeCases: db.cases.filter((c) => c.status !== 'Encerrado').length,
    activeClients: db.clients.filter((c) => c.status === 'Ativo').length,
    revenue, expenses, net: revenue - expenses, pending, overdueInvoices: overdue,
    urgent: urgentDeadlines(db, 7),
    monthly: monthlySeries(db, 6),
    byArea: casesByArea(db),
  };
}

/** Carga de trabalho por membro (advogados e restante equipa). */
export function caseLoad(db: Database) {
  return db.members.map((m) => {
    const mine = db.cases.filter((c) => c.lawyerIds.includes(m.id));
    const tasks = db.tasks.filter((t) => t.assigneeId === m.id && t.status !== 'Concluído');
    return {
      member: m,
      activeCases: mine.filter((c) => c.status !== 'Encerrado').length,
      totalCases: mine.length,
      openTasks: tasks.length,
    };
  });
}

export function reportData(db: Database, range: Range) {
  const revenueByMemberMap: Record<string, number> = {};
  for (const t of db.transactions) {
    if (t.type !== 'receita' || !inRange(t.date, range)) continue;
    const k = t.memberId ?? '—';
    revenueByMemberMap[k] = (revenueByMemberMap[k] ?? 0) + t.amount;
  }
  const nameOf = (id: string) => db.members.find((m) => m.id === id)?.name ?? 'Sem atribuição';
  const revenueByMember = Object.entries(revenueByMemberMap)
    .map(([id, value]) => ({ name: nameOf(id), value }))
    .sort((a, b) => b.value - a.value);
  const done = db.tasks.filter((t) => t.status === 'Concluído').length;
  return {
    revenueByMember,
    taskCompletionRate: db.tasks.length ? Math.round((done / db.tasks.length) * 100) : 0,
    tasksByStatus: TASK_STATUSES.map((s) => ({ name: s, value: db.tasks.filter((t) => t.status === s).length })),
    tasksByPriority: PRIORITIES.map((p: Priority) => ({ name: p, value: db.tasks.filter((t) => t.priority === p).length })),
    casesByArea: casesByArea(db),
    casesByStatus: casesByStatus(db),
    load: caseLoad(db),
    monthly: monthlySeries(db, 12),
  };
}
