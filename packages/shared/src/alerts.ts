import type { Client, Database, Invoice } from './types';
import { PARTY_LABEL } from './types';
import { addDays, daysUntil, formatDate, formatDateTime, formatMZN, maputoDate, todayISO } from './format';
import { invoiceStatus } from './selectors';

export const DEFAULT_ALERT_DAYS = 5;
export const ALERT_DAY_CHOICES = [1, 2, 3, 5, 7, 10, 15, 30] as const;

export type AlertKind = 'pronuncia' | 'prazo' | 'audiencia' | 'custo' | 'divida' | 'tarefa' | 'reacao';
export type AlertLang = 'pt' | 'en';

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

function fallbackList(fallback: number | number[] | undefined): number[] {
  const raw = fallback == null ? [DEFAULT_ALERT_DAYS] : Array.isArray(fallback) ? fallback : [fallback];
  const list = [...new Set(raw.map((n) => chosenDays(Number(n))))].sort((a, b) => b - a);
  return list.length ? list : [DEFAULT_ALERT_DAYS];
}

/** Dias em que o evento deve avisar. O evento pode ter a sua própria lista. */
export function eventLeads(alertOn: number[] | undefined, alertDays: number | undefined, fallback: number | number[] | undefined): number[] {
  if (alertOn?.length) return [...new Set(alertOn.map((n) => chosenDays(n)))].sort((a, b) => b - a);
  if (alertDays) return [chosenDays(alertDays)];
  return fallbackList(fallback);
}

function hitsDay(days: number, leads: number[]) {
  return days <= 0 || leads.includes(days);
}

const COPY = {
  pt: {
    pronuncia: 'Pronúncia no tribunal', prazo: 'Prazo', audiencia: 'Audiência', custo: 'Custo por cumprir',
    divida: 'Cliente em dívida', tarefa: 'Tarefa', reacao: 'Expediente para reagir',
    who: 'Responsável', lawyer: 'Advogado responsável', process: 'Processo', client: 'Cliente', value: 'Valor',
    fine: 'Sem resposta a tempo há risco de multa.', react: 'Reaja dentro do prazo.', due: 'vence',
    late: (n: number) => `${n} dia(s) em atraso`, today: 'é hoje', one: 'falta 1 dia', many: (n: number) => `faltam ${n} dias`,
    owes: 'deve', taskLine: 'Tarefa', invoice: 'Fatura',
  },
  en: {
    pronuncia: 'Court filing', prazo: 'Deadline', audiencia: 'Hearing', custo: 'Cost to settle',
    divida: 'Client debt', tarefa: 'Task', reacao: 'Deadline to react',
    who: 'Responsible', lawyer: 'Responsible lawyer', process: 'Case', client: 'Client', value: 'Amount',
    fine: 'A late filing can draw a fine.', react: 'React before the deadline.', due: 'due',
    late: (n: number) => `${n} day(s) overdue`, today: 'is today', one: '1 day left', many: (n: number) => `${n} days left`,
    owes: 'owes', taskLine: 'Task', invoice: 'Invoice',
  },
};

function whenText(days: number, lang: AlertLang) {
  const c = COPY[lang];
  if (days < 0) return c.late(Math.abs(days));
  if (days === 0) return c.today;
  if (days === 1) return c.one;
  return c.many(days);
}

export function officeAlerts(db: Database, fallbackDays: number | number[] = DEFAULT_ALERT_DAYS, lang: AlertLang = 'pt'): OfficeAlert[] {
  const out: OfficeAlert[] = [];
  const copy = COPY[lang];
  const leads = fallbackList(fallbackDays);
  const clientName = (id?: string) => db.clients.find((c) => c.id === id)?.name;
  const caseNumber = (id?: string) => db.cases.find((c) => c.id === id)?.number;

  for (const e of db.events) {
    if (e.done || e.type === 'Reunião') continue;
    const days = daysUntil(e.startAt);
    const eventDays = eventLeads(e.alertOn, e.alertDays, leads);
    if (!hitsDay(days, eventDays)) continue;
    const kind: AlertKind = e.type === 'Reação' ? 'reacao' : e.type === 'Pronúncia' ? 'pronuncia' : e.type === 'Custo' ? 'custo' : e.type === 'Audiência' ? 'audiencia' : 'prazo';
    const who = e.party ? PARTY_LABEL[e.party] : copy.lawyer;
    const bits = [
      `${copy[kind]}: ${whenText(days, lang)}. Data: ${formatDateTime(e.startAt)}.`,
      `${copy.who}: ${who}.`,
      caseNumber(e.caseId) ? `${copy.process} ${caseNumber(e.caseId)}.` : '',
      clientName(e.clientId) ? `${copy.client} ${clientName(e.clientId)}.` : '',
      e.location ? `Local: ${e.location}.` : '',
      e.amount ? `${copy.value} ${formatMZN(e.amount)}.` : '',
      e.notes ? e.notes : '',
      e.type === 'Pronúncia' ? copy.fine : '',
      e.type === 'Reação' ? copy.react : '',
    ].filter(Boolean);
    out.push({
      id: `e:${e.id}`, kind, title: e.title, body: bits.join(' '), days, due: maputoDate(e.startAt),
      href: '/calendario', sound: true, caseId: e.caseId, clientId: e.clientId,
    });
  }

  for (const t of db.tasks) {
    if (t.status === 'Concluído' || !t.dueDate) continue;
    const days = daysUntil(t.dueDate);
    if (!hitsDay(days, leads)) continue;
    out.push({
      id: `t:${t.id}`, kind: 'tarefa', title: t.title,
      body: `${copy.taskLine}: ${whenText(days, lang)} (${formatDate(t.dueDate)}).${caseNumber(t.caseId) ? ` ${copy.process} ${caseNumber(t.caseId)}.` : ''}`,
      days, due: t.dueDate, href: '/tarefas', sound: true, caseId: t.caseId, clientId: t.clientId,
    });
  }

  for (const i of db.invoices) {
    const st = invoiceStatus(i);
    if (st === 'Pago') continue;
    const days = daysUntil(i.dueDate);
    const name = clientName(i.clientId) ?? copy.client;
    const late = days < 0
      ? (lang === 'en' ? `The due date ${formatDate(i.dueDate)} has passed.` : `A data limite ${formatDate(i.dueDate)} já passou.`)
      : (lang === 'en' ? `Due on ${formatDate(i.dueDate)}.` : `Devia ser paga até ${formatDate(i.dueDate)}.`);
    out.push({
      id: `i:${i.id}`, kind: 'divida',
      title: `${name} ${copy.owes} ${formatMZN(i.amount)}`,
      body: `${copy.invoice} ${i.number}. ${late} ${whenText(days, lang)}. ${copy.value} ${formatMZN(i.amount)}.${caseNumber(i.caseId) ? ` ${copy.process} ${caseNumber(i.caseId)}.` : ''}`,
      days, due: i.dueDate, href: '/financeiro', sound: days < 0 || hitsDay(days, leads), caseId: i.caseId, clientId: i.clientId,
    });
  }

  return out.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}

/** Momento em que o alerta deve tocar: de manhã, em Beira, N dias antes. */
export function alertFireDate(due: string, leadDays: number): Date {
  const day = addDays(due, -Math.max(0, leadDays));
  return new Date(`${day}T08:00:00+02:00`);
}

export interface AlertPlan { id: string; title: string; body: string; when: string }

/** Plano para o telemóvel tocar mesmo com a aplicação fechada. */
export function alertPlan(db: Database, fallbackDays: number | number[] = DEFAULT_ALERT_DAYS): AlertPlan[] {
  const plans: AlertPlan[] = [];
  const leads = fallbackList(fallbackDays);
  const name = (id?: string) => db.clients.find((c) => c.id === id)?.name;
  const caseNumber = (id?: string) => db.cases.find((c) => c.id === id)?.number;
  const add = (id: string, title: string, body: string, due: string, lead: number) => {
    const when = alertFireDate(due, lead);
    plans.push({ id, title, body, when: when.toISOString() });
  };
  const whenLead = (lead: number) => (lead < 0 ? `${Math.abs(lead)} dia(s) em atraso` : lead === 0 ? 'é hoje' : lead === 1 ? 'falta 1 dia' : `faltam ${lead} dias`);
  for (const e of db.events) {
    if (e.done || e.type === 'Reunião') continue;
    const who = e.party ? PARTY_LABEL[e.party] : 'Advogado responsável';
    const due = maputoDate(e.startAt);
    const days = daysUntil(e.startAt);
    const bodyFor = (lead: number) => [
      `${e.type}: ${whenLead(lead)}. Data: ${formatDateTime(e.startAt)}.`,
      `Quem cumpre: ${who}.`,
      caseNumber(e.caseId) ? `Processo ${caseNumber(e.caseId)}.` : '',
      name(e.clientId) ? `Cliente ${name(e.clientId)}.` : '',
      e.location ? `Local: ${e.location}.` : '',
      e.amount ? `Valor ${formatMZN(e.amount)}.` : '',
      e.notes ? e.notes : '',
      e.type === 'Pronúncia' ? 'Sem resposta a tempo há risco de multa.' : '',
      e.type === 'Reação' ? 'Reaja dentro do prazo.' : '',
    ].filter(Boolean).join(' ');
    const chosen = eventLeads(e.alertOn, e.alertDays, leads);
    for (const lead of chosen) add(`e:${e.id}:${lead}`, e.title, bodyFor(lead), due, lead);
    if (!chosen.includes(0) && days >= 0) add(`e:${e.id}:0`, e.title, bodyFor(0), due, 0);
    if (days < 0) add(`e:${e.id}:late:${todayISO()}`, e.title, bodyFor(days), todayISO(), 0);
  }
  for (const t of db.tasks) {
    if (t.status === 'Concluído' || !t.dueDate) continue;
    const days = daysUntil(t.dueDate);
    const body = `Tarefa: ${whenLead(days)}. Data: ${formatDate(t.dueDate)}.${caseNumber(t.caseId) ? ` Processo ${caseNumber(t.caseId)}.` : ''}${t.description ? ` ${t.description}` : ''}`;
    for (const lead of leads) add(`t:${t.id}:${lead}`, t.title, body, t.dueDate, lead);
    if (!leads.includes(0) && days >= 0) add(`t:${t.id}:0`, t.title, body, t.dueDate, 0);
    if (days < 0) add(`t:${t.id}:late:${todayISO()}`, t.title, body, todayISO(), 0);
  }
  for (const i of db.invoices) {
    if (invoiceStatus(i) === 'Pago') continue;
    const days = daysUntil(i.dueDate);
    const title = `${name(i.clientId) ?? 'Cliente'} ainda não pagou`;
    const body = `Fatura ${i.number}: ${formatMZN(i.amount)}. ${days < 0 ? `A data limite ${formatDate(i.dueDate)} já passou.` : `Devia ser paga até ${formatDate(i.dueDate)}.`} ${whenLead(days)}.${caseNumber(i.caseId) ? ` Processo ${caseNumber(i.caseId)}.` : ''}`;
    for (const lead of leads) add(`i:${i.id}:${lead}`, title, body, i.dueDate, lead);
    if (!leads.includes(0) && days >= 0) add(`i:${i.id}:0`, title, body, i.dueDate, 0);
    if (days < 0) add(`i:${i.id}:late:${todayISO()}`, title, body, todayISO(), 0);
  }
  return plans.sort((a, b) => a.when.localeCompare(b.when)).slice(0, 120);
}

export interface ClientDebt {
  client: Client;
  invoices: Invoice[];
  total: number;
  overdue: number;
  oldestDue: string;
  lawyers: string;
}

const ACTIVITY_KIND: Record<string, { pt: string; en: string; href: string }> = {
  members: { pt: 'Equipa', en: 'Team', href: '/equipa' },
  clients: { pt: 'Cliente', en: 'Client', href: '/clientes' },
  cases: { pt: 'Processo', en: 'Case', href: '/casos' },
  caseEvents: { pt: 'Andamento', en: 'Case note', href: '/casos' },
  tasks: { pt: 'Tarefa', en: 'Task', href: '/tarefas' },
  events: { pt: 'Prazo', en: 'Deadline', href: '/calendario' },
  documents: { pt: 'Documento', en: 'Document', href: '/documentos' },
  transactions: { pt: 'Movimento', en: 'Entry', href: '/financeiro' },
  invoices: { pt: 'Fatura', en: 'Invoice', href: '/financeiro' },
  provisionMoves: { pt: 'Provisão', en: 'Provision', href: '/provisao' },
};

export function activityNotice(db: Database, activity: { entity: string; title: string; field: string; from?: string; to: string; authorId?: string; at: string }, lang: 'pt' | 'en' = 'pt') {
  const who = db.members.find((m) => m.id === activity.authorId)?.name ?? (lang === 'en' ? 'Someone' : 'Alguém');
  const kind = ACTIVITY_KIND[activity.entity] ?? { pt: 'Registo', en: 'Record', href: '/' };
  const label = lang === 'en' ? kind.en : kind.pt;
  const change = activity.from ? `${activity.from} → ${activity.to}` : activity.to;
  return {
    title: `${who} · ${label}`,
    body: `${activity.title}. ${change}.`,
    href: kind.href,
    kind: label,
  };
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
