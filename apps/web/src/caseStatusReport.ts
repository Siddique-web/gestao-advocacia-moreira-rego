import { formatDate, formatMZN, normalize, type CalendarEvent, type Case, type Client, type Database } from '@adv/shared';
import type { DocLang, DocSection } from './exportDoc';

const STATUS: Record<string, string> = {
  Aberto: 'Open', 'Em Andamento': 'In progress', Suspenso: 'Stayed', Encerrado: 'Closed',
};
const AREA: Record<string, string> = {
  Cível: 'Civil', Laboral: 'Labour', Criminal: 'Criminal', 'Comercial/Societário': 'Commercial / corporate',
  'Fiscal/Tributário': 'Tax', Administrativo: 'Administrative', Família: 'Family', Transgressão: 'Transgression', Outras: 'Other',
};

const COURTS = [
  { id: 'labor', pt: 'TRIBUNAL DO TRABALHO', en: 'LABOR COURT', min: 2 },
  { id: 'admin', pt: 'TRIBUNAL ADMINISTRATIVO', en: 'ADMINISTRATIVE COURT', min: 2 },
  { id: 'criminal', pt: 'TRIBUNAL CRIMINAL', en: 'CRIMINAL COURT', min: 5 },
  { id: 'follow', pt: '', en: '', min: 4 },
  { id: 'customs', pt: 'TRIBUNAL ADUANEIRO', en: 'CUSTOMS COURT', min: 1 },
  { id: 'tax', pt: 'TRIBUNAL FISCAL', en: 'TAX ENFORCEMENT COURT', min: 1 },
] as const;

type CourtId = (typeof COURTS)[number]['id'];

function esc(v: string | number) {
  return String(v).replace(/\u00A0/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function courtId(area: string, court: string, number: string): CourtId {
  const blob = normalize(`${court} ${area} ${number}`);
  if (/tjps/.test(blob)) return 'follow';
  if (/aduaneir|alfand|customs/.test(blob)) return 'customs';
  if (area === 'Fiscal/Tributário' || /fiscal|tribut|tax|execuc/.test(blob)) return 'tax';
  if (area === 'Laboral' || /\btrabalho\b|\blabor\b/.test(blob)) return 'labor';
  if (area === 'Administrativo' || /administrativ/.test(blob)) return 'admin';
  if (area === 'Criminal' || /\bcriminal\b/.test(blob)) return 'criminal';
  return 'follow';
}

function nextStep(item: Case, events: CalendarEvent[], lang: DocLang) {
  const open = events.filter((e) => !e.done).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const lines = open.slice(0, 3).map((e) => `${e.title} · ${formatDate(e.startAt)}`);
  if (item.lawyerDuty?.trim()) lines.push(item.lawyerDuty.trim());
  if (lines.length) return lines.join('\n');
  return lang === 'en' ? 'No next step recorded.' : 'Sem próximo passo registado.';
}

function observation(item: Case, db: Database) {
  const last = db.caseEvents.filter((e) => e.caseId === item.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  return [item.description, item.clientDuty, last ? `${formatDate(last.date)} · ${last.title}` : ''].map((v) => v?.trim()).filter(Boolean).join('\n');
}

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
  clientName: string;
  reportTitle: string;
  pendingLabel: string;
  heads: string[][];
  groups: { court: string; rows: CaseStatusRow[] }[];
}

const HEADS = {
  pt: [['N.º'], ['Ref. do processo'], ['Partes'], ['Valor/MT'], ['Tipo'], ['Estado atual'], ['Próximos', 'passos/prazos'], ['Obs.']],
  en: [['Ord.'], ['Case Ref.'], ['Parties'], ['Value/MT'], ['Case/Type'], ['Current Status'], ['Next', 'Steps/deadlines'], ['Obs.']],
};
const KINDS = ['ord', 'ref', 'party', 'money', 'type', 'status', 'next', 'obs'];
const WIDTHS = [6, 12, 15, 11, 14, 12, 18, 12];

/** Mapa de processos pendentes, na ordem da folha do escritório. */
export function caseStatusView(db: Database, client: Client, lang: DocLang): CaseStatusView {
  const en = lang === 'en';
  const pending = db.cases
    .filter((c) => c.clientId === client.id && c.status !== 'Encerrado')
    .sort((a, b) => a.number.localeCompare(b.number));
  const buckets = new Map<CourtId, Case[]>();
  for (const item of pending) {
    const id = courtId(item.area, item.court, item.number);
    buckets.set(id, [...(buckets.get(id) ?? []), item]);
  }
  const groups = COURTS.map((court) => {
    const items = buckets.get(court.id) ?? [];
    const unlabeled = court.id === 'follow' && items.every((item) => /tjps/.test(normalize(`${item.court} ${item.number}`)) || !item.court.trim());
    const title = court.id === 'follow' && items.length > 0 && !unlabeled
      ? (en ? 'OTHER COURTS' : 'OUTROS TRIBUNAIS')
      : (en ? court.en : court.pt);
    return {
      court: title,
      rows: padRows(rowsOf(items, client, db, en, lang), court.min),
    };
  });
  return {
    clientName: client.name,
    reportTitle: en ? 'LEGAL CASE STATUS REPORT' : 'RELATÓRIO DO ESTADO DOS PROCESSOS',
    pendingLabel: en ? 'PENDING CASES' : 'PROCESSOS PENDENTES',
    heads: HEADS[lang],
    groups,
  };
}

function rowsOf(items: Case[], client: Client, db: Database, en: boolean, lang: DocLang): CaseStatusRow[] {
  return items.map((item, index) => ({
    ord: index + 1,
    ref: item.number,
    parties: client.name,
    value: formatMZN(item.value, { suffix: false }).replace(/\u00A0/g, ' '),
    type: [en ? (AREA[item.area] ?? item.area) : item.area, item.court].filter((v) => v?.trim()).join(' · '),
    status: en ? (STATUS[item.status] ?? item.status) : item.status,
    next: nextStep(item, db.events.filter((e) => e.caseId === item.id), lang),
    obs: [item.judge?.trim() ? `${en ? 'Section' : 'Secção'}: ${item.judge.trim()}` : '', observation(item, db)].filter(Boolean).join('\n'),
  }));
}

function padRows(rows: CaseStatusRow[], min: number): CaseStatusRow[] {
  const next = [...rows];
  while (next.length < min) next.push({ ...blankRow(), ord: next.length + 1 });
  return next;
}

export function caseStatusSections(db: Database, client: Client, lang: DocLang): { title: string; sections: DocSection[] } {
  const view = caseStatusView(db, client, lang);
  const cols = WIDTHS.map((n) => `<col style="width:${n}%" />`).join('');
  const head = view.heads.map((lines, i) => `<th class="${KINDS[i]}">${lines.map((line) => esc(line)).join('<br>')}</th>`).join('');
  const body = view.groups.map((group) => {
    const banner = group.court ? `<tr><td class="banner" colspan="8">${esc(group.court)}</td></tr>` : '';
    const lines = group.rows.map((row) => {
      const cells = [row.ord || '', row.ref, row.parties, row.value, row.type, row.status, row.next, row.obs];
      return `<tr>${cells.map((cell, i) => `<td class="${KINDS[i]}">${esc(cell).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`;
    }).join('');
    return banner + lines;
  }).join('');
  const mast = `<div class="mast"><p class="who">${esc(view.clientName)}</p><p class="docname">${esc(view.reportTitle)}</p><p class="pending">– ${esc(view.pendingLabel)}</p></div>`;
  const html = `${mast}<table class="sheet form"><colgroup>${cols}</colgroup><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  return { title: view.reportTitle, sections: [{ heading: '', rows: [], html, bare: true }] };
}

function blankRow(): CaseStatusRow {
  return { ord: 0, ref: '', parties: '', value: '', type: '', status: '', next: '', obs: '' };
}
