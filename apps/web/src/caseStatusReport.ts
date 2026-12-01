import { formatDate, formatMZN, type CalendarEvent, type Case, type Client, type Database } from '@adv/shared';
import type { DocLang, DocSection } from './exportDoc';

const STATUS: Record<string, string> = {
  Aberto: 'Open', 'Em Andamento': 'In progress', Suspenso: 'Stayed', Encerrado: 'Closed',
};
const AREA: Record<string, string> = {
  Cível: 'Civil', Laboral: 'Labour', Criminal: 'Criminal', 'Comercial/Societário': 'Commercial / corporate',
  'Fiscal/Tributário': 'Tax', Administrativo: 'Administrative', Família: 'Family', Disciplinar: 'Disciplinary', Outras: 'Other',
};

function esc(v: string | number) {
  return String(v).replace(/\u00A0/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function courtHeading(area: string, court: string, lang: DocLang) {
  const name = court.trim();
  const customs = /aduaneir|alfând|alfand|customs/i.test(`${name} ${area}`);
  const withName = (label: string) => (name ? `${label} — ${name}` : label);
  if (lang === 'en') {
    if (customs) return withName('CUSTOMS COURT');
    if (area === 'Laboral') return withName('LABOR COURT');
    if (area === 'Administrativo') return withName('ADMINISTRATIVE COURT');
    if (area === 'Criminal') return withName('CRIMINAL COURT');
    if (area === 'Disciplinar') return withName('DISCIPLINARY PROCEEDINGS');
    return (name || 'COURT').toUpperCase();
  }
  if (customs) return withName('TRIBUNAL ADUANEIRO');
  if (area === 'Laboral') return withName('TRIBUNAL DO TRABALHO');
  if (area === 'Administrativo') return withName('TRIBUNAL ADMINISTRATIVO');
  if (area === 'Criminal') return withName('TRIBUNAL CRIMINAL');
  if (area === 'Disciplinar') return withName('PROCESSO DISCIPLINAR');
  return (name || 'Tribunal').toUpperCase();
}

function nextStep(events: CalendarEvent[], lang: DocLang) {
  const open = events.filter((e) => !e.done).sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  if (!open) return lang === 'en' ? 'No deadline on the calendar.' : 'Sem prazo no calendário.';
  return `${open.title} · ${formatDate(open.startAt)}`;
}

const ORDER = ['Laboral', 'Administrativo', 'Criminal', 'Disciplinar', 'Fiscal/Tributário'];

export interface CaseStatusRow {
  ord: number;
  ref: string;
  parties: string;
  value: string;
  type: string;
  status: string;
  next: string;
  obs: string;
}

export interface CaseStatusView {
  title: string;
  pendingLabel: string;
  heads: string[];
  groups: { court: string; rows: CaseStatusRow[] }[];
}

const HEADS = {
  pt: ['N.º', 'Ref. do processo', 'Partes', 'Valor/MT', 'Tipo', 'Estado atual', 'Próximos passos/prazos', 'Obs.'],
  en: ['Ord.', 'Case Ref.', 'Parties', 'Value/MT', 'Case/Type', 'Current Status', 'Next Steps/deadlines', 'Obs.'],
};
const KINDS = ['ord', 'ref', 'party', 'money', 'type', 'status', 'next', 'obs'];
const WIDTHS = [6, 14, 16, 13, 12, 12, 15, 12];

/** Relatório de processos pendentes, no formato do mapa por tribunal, só com casos reais. */
export function caseStatusView(db: Database, client: Client, lang: DocLang): CaseStatusView {
  const en = lang === 'en';
  const pending = db.cases.filter((c) => c.clientId === client.id && c.status !== 'Encerrado');
  const grouped = new Map<string, Case[]>();
  for (const item of pending) {
    const key = courtHeading(item.area, item.court, lang);
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  const rank = (key: string) => {
    const area = ORDER.find((item) => key.startsWith(courtHeading(item, '', lang)));
    return area ? ORDER.indexOf(area) : ORDER.length;
  };
  const groups = [...grouped.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((court) => ({
    court,
    rows: (grouped.get(court) ?? []).map((item, index) => ({
      ord: index + 1,
      ref: item.number,
      parties: client.name,
      value: formatMZN(item.value).replace(/\u00A0/g, ' '),
      type: en ? (AREA[item.area] ?? item.area) : item.area,
      status: en ? (STATUS[item.status] ?? item.status) : item.status,
      next: nextStep(db.events.filter((e) => e.caseId === item.id), lang),
      obs: item.description || item.clientDuty || '—',
    })),
  }));
  return {
    title: en ? `Legal case status report — ${client.name}` : `Relatório de processos pendentes — ${client.name}`,
    pendingLabel: en ? 'Pending cases' : 'Processos pendentes',
    heads: HEADS[lang],
    groups,
  };
}

export function caseStatusSections(db: Database, client: Client, lang: DocLang): { title: string; sections: DocSection[] } {
  const view = caseStatusView(db, client, lang);
  const cols = WIDTHS.map((n) => `<col style="width:${n}%" />`).join('');
  const body = view.groups.map((group) => {
    const banner = `<tr><td class="banner" colspan="8">${esc(group.court)}</td></tr>`;
    const lines = group.rows.map((row) => {
      const cells = [row.ord, row.ref, row.parties, row.value, row.type, row.status, row.next, row.obs];
      return `<tr>${cells.map((cell, i) => `<td class="${KINDS[i]}">${esc(cell)}</td>`).join('')}</tr>`;
    }).join('');
    return banner + lines;
  }).join('');
  const empty = lang === 'en' ? 'This client has no pending cases.' : 'Este cliente não tem processos pendentes.';
  const html = `<table class="sheet"><colgroup>${cols}</colgroup><thead><tr>${view.heads.map((cell, i) => `<th class="${KINDS[i]}">${esc(cell)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="8">${esc(empty)}</td></tr>`}</tbody></table>`;
  return { title: view.title, sections: [{ heading: view.pendingLabel, rows: [], html }] };
}
