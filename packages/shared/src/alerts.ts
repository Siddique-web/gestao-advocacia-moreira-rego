import type { Client, Database, Invoice } from './types';
import { PARTY_LABEL } from './types';
import { addDays, daysUntil, formatDate, formatMZN, maputoDate } from './format';
import { invoiceStatus } from './selectors';

export const DEFAULT_ALERT_DAYS = 5;
export const ALERT_DAY_CHOICES = [1, 2, 3, 5, 7, 10, 15, 30] as const;

export type AlertKind = 'pronuncia' | 'prazo' | 'audiencia' | 'custo' | 'divida' | 'tarefa';

export interface OfficeAlert {
  id: string;
  kind: AlertKind;
  title: string;
  body: string;
  days: number;
  due: string;
  href: string;
  /** Toca o aviso: já entrou na janela escolhida ou está em atraso. */
  sound: boolean;
  caseId?: string;
  clientId?: string;
}

export function chosenDays(n: number | undefined, fallback = DEFAULT_ALERT_DAYS) {
  const v = n && n > 0 ? n : fallback;
  return Math.min(60, Math.max(1, Math.round(v)));
}

const KIND_LEAD: Record<string, string> = {
  pronuncia: 'Pronúncia no tribunal',
  prazo: 'Prazo',
  audiencia: 'Audiência',
  custo: 'Custo por cumprir',
  divida: 'Cliente em dívida',
  tarefa: 'Tarefa',
};

function whenText(days: number) {
  if (days < 0) return `${Math.abs(days)} dia(s) em atraso`;
  if (days === 0) return 'é hoje';
  if (days === 1) return 'falta 1 dia';
  return `faltam ${days} dias`;
}

export function officeAlerts(db: Database, fallbackDays = DEFAULT_ALERT_DAYS): OfficeAlert[] {
  const out: OfficeAlert[] = [];
  const clientName = (id?: string) => db.clients.find((c) => c.id === id)?.name;
  const caseNumber = (id?: string) => db.cases.find((c) => c.id === id)?.number;

  for (const e of db.events) {
    if (e.done || e.type === 'Reunião') continue;
    const lead = chosenDays(e.alertDays, fallbackDays);
    const days = daysUntil(e.startAt);
    if (days > lead) continue;
    const kind: AlertKind = e.type === 'Pronúncia' ? 'pronuncia' : e.type === 'Custo' ? 'custo' : e.type === 'Audiência' ? 'audiencia' : 'prazo';
    const who = e.party ? PARTY_LABEL[e.party] : 'Advogado responsável';
    const bits = [
      `${KIND_LEAD[kind]}: ${whenText(days)} (${formatDate(e.startAt)}).`,
      `Responsável: ${who}.`,
      caseNumber(e.caseId) ? `Processo ${caseNumber(e.caseId)}.` : '',
      clientName(e.clientId) ? `Cliente ${clientName(e.clientId)}.` : '',
      e.amount ? `Valor ${formatMZN(e.amount)}.` : '',
      e.type === 'Pronúncia' ? 'Sem resposta a tempo há risco de multa.' : '',
    ].filter(Boolean);
    out.push({
      id: `e:${e.id}`, kind, title: e.title, body: bits.join(' '), days, due: maputoDate(e.startAt),
      href: '/calendario', sound: true, caseId: e.caseId, clientId: e.clientId,
    });
  }

  for (const t of db.tasks) {
    if (t.status === 'Concluído' || !t.dueDate) continue;
    const days = daysUntil(t.dueDate);
    const lead = chosenDays(undefined, fallbackDays);
    if (days > lead) continue;
    out.push({
      id: `t:${t.id}`, kind: 'tarefa', title: t.title,
      body: `Tarefa: ${whenText(days)} (${formatDate(t.dueDate)}).${caseNumber(t.caseId) ? ` Processo ${caseNumber(t.caseId)}.` : ''}`,
      days, due: t.dueDate, href: '/tarefas', sound: true, caseId: t.caseId, clientId: t.clientId,
    });
  }

  for (const i of db.invoices) {
    const st = invoiceStatus(i);
    if (st === 'Pago') continue;
    const days = daysUntil(i.dueDate);
    const lead = chosenDays(undefined, fallbackDays);
    const name = clientName(i.clientId) ?? 'Cliente';
    out.push({
      id: `i:${i.id}`, kind: 'divida',
      title: `${name} deve ${formatMZN(i.amount)}`,
      body: `Fatura ${i.number}: ${st === 'Vencido' ? whenText(days) : whenText(days)} (vence ${formatDate(i.dueDate)}).${caseNumber(i.caseId) ? ` Processo ${caseNumber(i.caseId)}.` : ''}`,
      days, due: i.dueDate, href: '/financeiro', sound: days <= lead, caseId: i.caseId, clientId: i.clientId,
    });
  }

  return out.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}

/** Momento em que o alerta deve tocar: de manhã, em Maputo, N dias antes. */
export function alertFireDate(due: string, leadDays: number): Date {
  const day = addDays(due, -Math.max(0, leadDays));
  return new Date(`${day}T08:00:00+02:00`);
}

export interface AlertPlan { id: string; title: string; body: string; when: string }

/** Plano para o telemóvel tocar mesmo com a aplicação fechada. */
export function alertPlan(db: Database, fallbackDays = DEFAULT_ALERT_DAYS): AlertPlan[] {
  const plans: AlertPlan[] = [];
  const name = (id?: string) => db.clients.find((c) => c.id === id)?.name;
  const add = (id: string, title: string, body: string, due: string, lead: number) => {
    const when = alertFireDate(due, lead);
    if (daysUntil(due) < -30 && when.getTime() < Date.now()) return;
    plans.push({ id, title, body, when: when.toISOString() });
  };
  for (const e of db.events) {
    if (e.done || e.type === 'Reunião') continue;
    const who = e.party ? PARTY_LABEL[e.party] : 'Advogado responsável';
    add(`e:${e.id}`, e.title, `${e.type}. ${who}.${name(e.clientId) ? ` Cliente ${name(e.clientId)}.` : ''} ${e.type === 'Pronúncia' ? 'Evite a multa: pronuncie-se a tempo.' : ''}`, maputoDate(e.startAt), chosenDays(e.alertDays, fallbackDays));
  }
  for (const t of db.tasks) {
    if (t.status === 'Concluído' || !t.dueDate) continue;
    add(`t:${t.id}`, t.title, `Tarefa programada para ${t.dueDate}.`, t.dueDate, chosenDays(undefined, fallbackDays));
  }
  for (const i of db.invoices) {
    if (invoiceStatus(i) === 'Pago') continue;
    add(`i:${i.id}`, `${name(i.clientId) ?? 'Cliente'} ainda não pagou`, `Fatura ${i.number}: ${formatMZN(i.amount)}. Não deixe esta dívida esquecida.`, i.dueDate, chosenDays(undefined, fallbackDays));
  }
  return plans.slice(0, 40);
}

export interface ClientDebt {
  client: Client;
  invoices: Invoice[];
  total: number;
  overdue: number;
  oldestDue: string;
  lawyers: string;
}

export function clientDebts(db: Database): ClientDebt[] {
  const open = db.invoices.filter((i) => invoiceStatus(i) !== 'Pago');
  const ids = [...new Set(open.map((i) => i.clientId))];
  return ids.map((id) => {
    const client = db.clients.find((c) => c.id === id)!;
    const invoices = open.filter((i) => i.clientId === id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const caseIds = new Set(invoices.map((i) => i.caseId).filter(Boolean) as string[]);
    const lawyerIds = new Set(db.cases.filter((c) => caseIds.has(c.id)).flatMap((c) => c.lawyerIds));
    const lawyers = [...lawyerIds].map((i) => db.members.find((m) => m.id === i)?.name).filter(Boolean).join(', ');
    return {
      client,
      invoices,
      total: invoices.reduce((s, i) => s + i.amount, 0),
      overdue: invoices.filter((i) => invoiceStatus(i) === 'Vencido').reduce((s, i) => s + i.amount, 0),
      oldestDue: invoices[0]?.dueDate ?? '',
      lawyers: lawyers || 'Sem advogado atribuído',
    };
  }).filter((d) => d.client).sort((a, b) => b.overdue - a.overdue || b.total - a.total);
}

export function clientDossier(db: Database, clientId: string) {
  const client = db.clients.find((c) => c.id === clientId);
  if (!client) return null;
  const cases = db.cases.filter((c) => c.clientId === clientId);
  const caseIds = new Set(cases.map((c) => c.id));
  const events = db.events.filter((e) => e.clientId === clientId || (e.caseId && caseIds.has(e.caseId)))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const tasks = db.tasks.filter((t) => t.clientId === clientId || (t.caseId && caseIds.has(t.caseId)));
  const invoices = db.invoices.filter((i) => i.clientId === clientId).sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const documents = db.documents.filter((d) => d.clientId === clientId || (d.caseId && caseIds.has(d.caseId)));
  const timeline = db.caseEvents.filter((e) => caseIds.has(e.caseId)).sort((a, b) => b.date.localeCompare(a.date));
  const owed = invoices.filter((i) => invoiceStatus(i) !== 'Pago');
  const paid = invoices.filter((i) => invoiceStatus(i) === 'Pago');
  return {
    client, cases, events, tasks, invoices, documents, timeline,
    owedTotal: owed.reduce((s, i) => s + i.amount, 0),
    paidTotal: paid.reduce((s, i) => s + i.amount, 0),
  };
}
