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
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

/** Relatório de processos pendentes, no formato do mapa por tribunal, só com casos reais. */
export function caseStatusSections(db: Database, client: Client, lang: DocLang): { title: string; sections: DocSection[] } {
  const en = lang === 'en';
  const pending = db.cases.filter((c) => c.clientId === client.id && c.status !== 'Encerrado');
  const groups = new Map<string, Case[]>();
  for (const item of pending) {
    const key = courtHeading(item.area, item.court, lang);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const rank = (key: string) => {
    const area = ORDER.find((item) => key.startsWith(courtHeading(item, '', lang)));
    return area ? ORDER.indexOf(area) : ORDER.length;
  };
  const keys = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const head = en
    ? ['Ord.', 'Case Ref.', 'Parties', 'Value/MT', 'Case/Type', 'Current Status', 'Next Steps/deadlines', 'Obs.']
    : ['N.º', 'Ref. do processo', 'Partes', 'Valor/MT', 'Tipo', 'Estado atual', 'Próximos passos/prazos', 'Obs.'];
  const body = keys.map((key) => {
    const rows = groups.get(key) ?? [];
    const banner = `<tr><td class="banner" colspan="8">${esc(key)}</td></tr>`;
    const lines = rows.map((item, index) => {
      const events = db.events.filter((e) => e.caseId === item.id);
      const cells = [
        index + 1,
        item.number,
        client.name,
        formatMZN(item.value),
        en ? (AREA[item.area] ?? item.area) : item.area,
        en ? (STATUS[item.status] ?? item.status) : item.status,
        nextStep(events, lang),
        item.description || item.clientDuty || '—',
      ];
      return `<tr>${cells.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`;
    }).join('');
    return banner + lines;
  }).join('');
  const empty = en ? 'This client has no pending cases.' : 'Este cliente não tem processos pendentes.';
  const html = `<table><thead><tr>${head.map((cell) => `<th>${esc(cell)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="8">${esc(empty)}</td></tr>`}</tbody></table>`;
  const title = en ? `Legal case status report — ${client.name}` : `Relatório de processos pendentes — ${client.name}`;
  const pendingLabel = en ? 'Pending cases' : 'Processos pendentes';
  return {
    title,
    sections: [
      {
        heading: en ? 'Client' : 'Cliente',
        rows: [
          [en ? 'Field' : 'Campo', en ? 'Detail' : 'Dado'],
          [en ? 'Name' : 'Nome', client.name],
          ['NUIT', client.nuit],
          [en ? 'Pending cases' : 'Processos pendentes', pending.length],
        ],
      },
      { heading: pendingLabel, rows: [], html },
    ],
  };
}
