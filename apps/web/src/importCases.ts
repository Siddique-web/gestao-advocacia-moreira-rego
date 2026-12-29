import {
  AREAS, CASE_STATUSES, normalize, onlyDigits, parseMZN, todayISO,
  type Area, type Case, type CaseStatus, type Database, type Member,
} from '@adv/shared';
import * as XLSX from 'xlsx';

export const CASE_IMPORT_HEADERS = [
  'Número', 'Tribunal', 'Cliente', 'NUIT', 'Advogado', 'Área', 'Estado',
  'Valor (MZN)', 'Data de abertura', 'Entidade', 'Dever do cliente', 'Dever do advogado', 'Descrição',
] as const;

const compact = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, '');

const COLUMNS: Record<string, string[]> = {
  number: ['numero', 'numerodoprocesso', 'nprocesso', 'nro', 'processo'],
  court: ['tribunal', 'seccao', 'tribunalseccao'],
  client: ['cliente', 'nomedocliente', 'denominacao'],
  nuit: ['nuit'],
  lawyer: ['advogado', 'advogados', 'responsavel', 'advogadoresponsavel'],
  area: ['area', 'areadodireito'],
  status: ['estado'],
  value: ['valor', 'valordacausa', 'valormzn'],
  opened: ['datadeabertura', 'abertura', 'data'],
  judge: ['entidade', 'juiz', 'magistrado'],
  clientDuty: ['deverdocliente', 'cabeaocliente'],
  lawyerDuty: ['deverdoadvogado', 'cabeaoadvogado'],
  description: ['descricao', 'descricaodocaso'],
};

export interface PlannedCase {
  line: number;
  action: 'criar' | 'atualizar';
  row: Partial<Case>;
  label: string;
}

export interface CaseImportPlan {
  ready: PlannedCase[];
  issues: { line: number; message: string }[];
}

function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const first = src.split('\n').find((line) => line.trim()) ?? '';
  const delim = (first.match(/;/g) ?? []).length >= (first.match(/,/g) ?? []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c));
}

function parseHtml(html: string): string[][] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let best: string[][] = [];
  for (const table of doc.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()));
    if (rows.length > best.length) best = rows;
  }
  return best;
}

export async function readCaseFile(file: File): Promise<string[][]> {
  const buf = await file.arrayBuffer();
  const head = new TextDecoder().decode(buf.slice(0, 250)).replace(/^\uFEFF/, '').trimStart();
  if (file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.txt') || (!head.startsWith('<') && head.includes(';') && !head.startsWith('PK'))) {
    return parseCsv(new TextDecoder().decode(buf));
  }
  if (head.startsWith('<')) return parseHtml(new TextDecoder().decode(buf));
  const book = XLSX.read(buf, { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, { header: 1, raw: false, defval: '' });
  return rows.map((r) => (Array.isArray(r) ? r : []).map((c) => String(c ?? '').trim()));
}

function headerMap(cells: string[]) {
  const map: Partial<Record<keyof typeof COLUMNS, number>> = {};
  cells.forEach((cell, index) => {
    const key = compact(cell);
    for (const [field, aliases] of Object.entries(COLUMNS)) {
      if (map[field as keyof typeof COLUMNS] != null) continue;
      if (aliases.includes(key)) map[field as keyof typeof COLUMNS] = index;
    }
  });
  return map.number != null && Object.keys(map).length >= 2 ? map : null;
}

function money(raw: string) {
  const t = raw.replace(/\s/g, '').replace(/mt$/i, '');
  if (!t) return 0;
  if (t.includes(',') ) return parseMZN(t);
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

function parseDate(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const pt = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})/);
  if (!pt) return null;
  const day = Number(pt[1]); const month = Number(pt[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${pt[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function pickArea(raw: string): Area | null {
  if (!raw.trim()) return 'Cível';
  const key = compact(raw);
  if (key === 'disciplinar') return 'Transgressão';
  return AREAS.find((a) => compact(a) === key) ?? null;
}

function pickStatus(raw: string): CaseStatus | null {
  if (!raw.trim()) return 'Aberto';
  const key = compact(raw);
  if (key === 'andamento' || key === 'emandamento') return 'Em Andamento';
  return CASE_STATUSES.find((s) => compact(s) === key) ?? null;
}

function matchClient(name: string, nuit: string, clients: Database['clients']) {
  const digits = onlyDigits(nuit);
  if (digits) {
    const byNuit = clients.filter((c) => onlyDigits(c.nuit) === digits);
    if (byNuit.length === 1) return { client: byNuit[0] };
    if (byNuit.length > 1) return { error: 'Há mais do que um cliente com este NUIT.' };
  }
  const wanted = normalize(name).trim();
  if (!wanted) return { error: 'Indique o cliente ou o NUIT.' };
  const exact = clients.filter((c) => normalize(c.name).trim() === wanted);
  if (exact.length === 1) return { client: exact[0] };
  if (exact.length > 1) return { error: 'Há mais do que um cliente com este nome. Indique o NUIT.' };
  const soft = clients.filter((c) => normalize(c.name).includes(wanted) || wanted.includes(normalize(c.name).trim()));
  if (soft.length === 1) return { client: soft[0] };
  return { error: `Cliente não encontrado: ${name || nuit}. Cadastre o cliente antes de importar o processo.` };
}

function matchLawyers(raw: string, lawyers: Member[]) {
  const parts = raw.split(/[;|\n]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return { error: 'Indique o advogado responsável.' };
  const ids: string[] = [];
  for (const part of parts) {
    const key = normalize(part).trim();
    const hit = lawyers.find((l) => normalize(l.name).trim() === key)
      ?? lawyers.find((l) => key.includes(normalize(l.name).trim()));
    if (!hit) return { error: `Advogado não encontrado: ${part}.` };
    if (!ids.includes(hit.id)) ids.push(hit.id);
  }
  return { ids };
}

export function planCaseImport(table: string[][], db: Pick<Database, 'cases' | 'clients' | 'members'>): CaseImportPlan {
  const ready: PlannedCase[] = [];
  const issues: { line: number; message: string }[] = [];
  let headerAt = -1;
  let cols: ReturnType<typeof headerMap> = null;
  for (let i = 0; i < Math.min(table.length, 20); i++) {
    const found = headerMap(table[i] ?? []);
    if (found) { headerAt = i; cols = found; break; }
  }
  if (!cols || headerAt < 0) {
    return { ready, issues: [{ line: 1, message: 'Não encontrei o cabeçalho. Use o modelo: Número, Tribunal, Cliente, NUIT, Advogado.' }] };
  }
  const columns = cols;
  const lawyers = db.members.filter((m) => m.role === 'advogado' || m.role === 'administrador');
  const seen = new Set<string>();
  const cell = (row: string[], field: keyof typeof COLUMNS) => {
    const index = columns[field];
    return index == null ? '' : (row[index] ?? '').trim();
  };

  table.forEach((row, index) => {
    if (index <= headerAt) return;
    const line = index + 1;
    if (!row.some((c) => c.trim())) return;
    const number = cell(row, 'number');
    if (!number) { issues.push({ line, message: 'Falta o número do processo.' }); return; }
    if (compact(number).startsWith('exemplo')) return;
    const key = compact(number);
    if (seen.has(key)) { issues.push({ line, message: `O número ${number} está repetido neste ficheiro.` }); return; }
    seen.add(key);
    const court = cell(row, 'court');
    if (!court) { issues.push({ line, message: `${number}: falta o tribunal.` }); return; }
    const client = matchClient(cell(row, 'client'), cell(row, 'nuit'), db.clients);
    if (!client.client) { issues.push({ line, message: `${number}: ${client.error}` }); return; }
    const lawyer = matchLawyers(cell(row, 'lawyer'), lawyers);
    if (!lawyer.ids) { issues.push({ line, message: `${number}: ${lawyer.error}` }); return; }
    const area = pickArea(cell(row, 'area'));
    if (!area) { issues.push({ line, message: `${number}: área inválida. Use uma das áreas do escritório.` }); return; }
    const status = pickStatus(cell(row, 'status'));
    if (!status) { issues.push({ line, message: `${number}: estado inválido. Use Aberto, Em Andamento, Suspenso ou Encerrado.` }); return; }
    const openedRaw = cell(row, 'opened');
    const openedAt = openedRaw ? parseDate(openedRaw) : todayISO();
    if (!openedAt) { issues.push({ line, message: `${number}: data de abertura inválida. Use AAAA-MM-DD ou DD/MM/AAAA.` }); return; }
    const existing = db.cases.find((c) => compact(c.number) === key);
    const rowCase: Partial<Case> = {
      ...(existing ? { id: existing.id } : {}),
      number, court, area, status, value: money(cell(row, 'value')),
      clientId: client.client.id, lawyerIds: lawyer.ids, openedAt,
    };
    const judge = cell(row, 'judge');
    const clientDuty = cell(row, 'clientDuty');
    const lawyerDuty = cell(row, 'lawyerDuty');
    const description = cell(row, 'description');
    if (judge) rowCase.judge = judge;
    if (clientDuty) rowCase.clientDuty = clientDuty;
    if (lawyerDuty) rowCase.lawyerDuty = lawyerDuty;
    if (description) rowCase.description = description;
    ready.push({ line, action: existing ? 'atualizar' : 'criar', row: rowCase, label: `${number} · ${client.client.name}` });
  });

  if (ready.length === 0 && issues.length === 0) issues.push({ line: headerAt + 1, message: 'O ficheiro não tem processos para importar.' });
  return { ready, issues };
}
