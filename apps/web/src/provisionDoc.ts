import { formatDate, formatMZN, provisionTotals, type Client, type Database, type ProvisionMove } from '@adv/shared';
import type { DocLang, DocSection } from './exportDoc';

const KIND = {
  pt: { disponibilizado: 'Cliente disponibilizou', uso: 'Usado', acrescentado: 'Empresa adiantou', reembolso: 'Cliente reembolsou' },
  en: { disponibilizado: 'Client paid in', uso: 'Used', acrescentado: 'Firm advanced', reembolso: 'Client repaid' },
};
const PURPOSE = {
  pt: { copias: 'Cópias', deslocamento: 'Deslocação', outro: 'Outro' },
  en: { copias: 'Copies', deslocamento: 'Travel', outro: 'Other' },
};

export function officeProvisionSections(db: Database, lang: DocLang): { title: string; sections: DocSection[] } {
  const en = lang === 'en';
  const head = en
    ? ['Client', 'Made available', 'Used', 'Still from the client', 'Firm added', 'Repaid', 'Still owes the firm']
    : ['Cliente', 'Disponibilizou', 'Usado', 'Ainda do cliente', 'Empresa acrescentou', 'Reembolsou', 'Ainda deve à empresa'];
  const rows = db.clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map((client) => {
    const totals = provisionTotals(db.provisionMoves.filter((m) => m.clientId === client.id));
    return [client.name, formatMZN(totals.deposited), formatMZN(totals.used), formatMZN(totals.clientLeft), formatMZN(totals.advanced), formatMZN(totals.repaid), formatMZN(totals.toRepay)];
  });
  const caseNo = (id?: string) => db.cases.find((c) => c.id === id)?.number ?? '';
  const who = (id?: string) => db.clients.find((c) => c.id === id)?.name ?? '';
  const author = (id?: string) => db.members.find((m) => m.id === id)?.name ?? '';
  const lineHead = en
    ? ['Date', 'Client', 'Movement', 'Purpose', 'Case', 'Amount', 'What it was for', 'Recorded by']
    : ['Data', 'Cliente', 'Movimento', 'Finalidade', 'Processo', 'Valor', 'Para quê', 'Registado por'];
  const lines = db.provisionMoves.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).map((move) => [
    formatDate(move.date), who(move.clientId), KIND[lang][move.kind], move.purpose ? PURPOSE[lang][move.purpose] : '', caseNo(move.caseId), formatMZN(move.amount), move.note ?? '', author(move.authorId),
  ]);
  return {
    title: en ? 'Client provision book' : 'Livro da provisão dos clientes',
    sections: [
      { heading: en ? 'Balance by client' : 'Saldo por cliente', rows: [head, ...rows] },
      { heading: en ? 'Every movement' : 'Todos os movimentos', rows: [lineHead, ...lines] },
    ],
  };
}

export function provisionSections(db: Database, client: Client, lang: DocLang): { title: string; sections: DocSection[] } {
  const en = lang === 'en';
  const moves = db.provisionMoves.filter((m) => m.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const totals = provisionTotals(moves);
  const caseNo = (id?: string) => db.cases.find((c) => c.id === id)?.number ?? '';
  const line = (move: ProvisionMove) => [
    formatDate(move.date),
    KIND[lang][move.kind],
    move.purpose ? PURPOSE[lang][move.purpose] : '',
    caseNo(move.caseId),
    formatMZN(move.amount),
    move.note ?? '',
  ];
  const head = en
    ? ['Date', 'Movement', 'Purpose', 'Case', 'Amount', 'What it was for']
    : ['Data', 'Movimento', 'Finalidade', 'Processo', 'Valor', 'Para quê'];
  const title = en ? `Client provision — ${client.name}` : `Provisão do cliente — ${client.name}`;
  const summary: (string | number)[][] = [
    [en ? 'Item' : 'Rubrica', en ? 'Amount' : 'Valor'],
    [en ? 'Client made available' : 'O cliente disponibilizou', formatMZN(totals.deposited)],
    [en ? 'Already used' : 'Já usado', formatMZN(totals.used)],
    [en ? 'Still available from the client' : 'Ainda disponível do cliente', formatMZN(totals.clientLeft)],
    [en ? 'Added by the firm' : 'Acrescentado pela empresa', formatMZN(totals.advanced)],
    [en ? 'Already repaid to the firm' : 'Já reembolsado à empresa', formatMZN(totals.repaid)],
    [en ? 'Client still has to pay' : 'O cliente ainda tem de pagar', formatMZN(totals.toRepay)],
  ];
  return {
    title,
    sections: [
      { heading: en ? 'Balance' : 'Saldo', rows: summary },
      { heading: en ? 'Movements' : 'Movimentos', rows: [head, ...moves.map(line)] },
    ],
  };
}
