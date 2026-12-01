import { useState } from 'react';
import {
  PROVISION_PURPOSES, formatDate, formatMZN, provisionTotals, todayISO, useDb, usePermission, useStore,
  type Client, type ProvisionPurpose,
} from '@adv/shared';
import { exportExcel, exportPdf, type DocLang } from '../exportDoc';
import { provisionSections } from '../provisionDoc';
import { useI18n } from '../i18n';
import { Field, Input } from './ui';

const PURPOSE_LABEL = {
  pt: { copias: 'Cópias', deslocamento: 'Deslocação', outro: 'Outro' },
  en: { copias: 'Copies', deslocamento: 'Travel', outro: 'Other' },
} as const;

export default function ClientProvision({ client }: { client: Client }) {
  const db = useDb();
  const store = useStore();
  const can = usePermission();
  const { lang } = useI18n();
  const en = lang === 'en';
  const moves = db.provisionMoves.filter((m) => m.clientId === client.id).sort((a, b) => b.date.localeCompare(a.date));
  const totals = provisionTotals(moves);
  const editable = can('clients', 'update');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [purpose, setPurpose] = useState<ProvisionPurpose>('copias');
  const [caseId, setCaseId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState('');
  const cases = db.cases.filter((c) => c.clientId === client.id);

  function value() {
    const n = Number(amount.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) { setError(en ? 'Enter an amount greater than zero.' : 'Indique um valor maior que zero.'); return 0; }
    setError('');
    return n;
  }

  async function save(kind: 'disponibilizado' | 'uso' | 'acrescentado' | 'reembolso') {
    const n = value();
    if (!n) return;
    if ((kind === 'uso' || kind === 'acrescentado') && !note.trim()) {
      setError(en ? 'Say what the money was used for.' : 'Diga para que é que o valor foi usado.');
      return;
    }
    const authorId = store.getState().session?.id;
    const base = { clientId: client.id, caseId: caseId || undefined, date, authorId, note: note.trim() || undefined };
    await store.save('provisionMoves', { ...base, kind, purpose: kind === 'disponibilizado' || kind === 'reembolso' ? undefined : purpose, amount: n });
    if (kind === 'uso') {
      const before = provisionTotals(moves);
      const fromClient = Math.min(n, before.clientLeft);
      const rest = n - fromClient;
      const newFirm = Math.max(0, rest - before.available + before.clientLeft);
      if (newFirm > 0) {
        await store.save('provisionMoves', {
          ...base,
          kind: 'acrescentado',
          purpose,
          amount: newFirm,
          note: note.trim() || (en ? 'The client provision ran out. The firm advanced this amount.' : 'A provisão do cliente terminou. A empresa adiantou este valor.'),
        });
      }
    }
    setAmount('');
    setNote('');
  }

  function send(kind: 'pdf' | 'xls', docLang: DocLang) {
    const report = provisionSections(db, client, docLang);
    const file = `provisao-${client.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`;
    if (kind === 'pdf') void exportPdf(report.title, report.sections, docLang);
    else void exportExcel(`${file}.xls`, report.title, report.sections, docLang);
  }

  return (
    <section className="card">
      <div className="row between gap">
        <h3>{en ? 'Copies, travel and client provision' : 'Cópias, deslocações e provisão do cliente'}</h3>
        <div className="row gap no-print">
          <button className="btn ghost small" type="button" onClick={() => send('pdf', 'pt')}>PDF PT</button>
          <button className="btn ghost small" type="button" onClick={() => send('pdf', 'en')}>PDF EN</button>
          <button className="btn small" type="button" onClick={() => send('xls', lang)}>Excel</button>
        </div>
      </div>
      <p className="muted">{en
        ? 'Record what the client made available, what was spent and on what, and what the firm added when that money ran out. The statement shows what the client still has to pay.'
        : 'Registe o que o cliente disponibilizou, o que foi gasto e para quê, e o que a empresa acrescentou quando esse dinheiro acabou. O extrato mostra o que o cliente ainda tem de pagar.'}</p>
      <div className="grid g3" style={{ margin: '12px 0' }}>
        <div className="stat"><div className="stat-label">{en ? 'Client made available' : 'Cliente disponibilizou'}</div><div className="stat-value">{formatMZN(totals.deposited)}</div></div>
        <div className="stat"><div className="stat-label">{en ? 'Already used' : 'Já usado'}</div><div className="stat-value">{formatMZN(totals.used)}</div></div>
        <div className="stat"><div className="stat-label">{en ? 'Still to pay the firm' : 'Ainda a pagar à empresa'}</div><div className="stat-value">{formatMZN(totals.toRepay)}</div></div>
      </div>
      {editable && (
        <div className="form" style={{ marginBottom: 12 }}>
          <Field label={en ? 'Amount (MT)' : 'Valor (MT)'}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label={en ? 'Date' : 'Data'}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={en ? 'Purpose' : 'Finalidade'}>
            <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value as ProvisionPurpose)}>
              {PROVISION_PURPOSES.map((item) => <option key={item} value={item}>{PURPOSE_LABEL[lang][item]}</option>)}
            </select>
          </Field>
          <Field label={en ? 'Case' : 'Processo'}>
            <select className="input" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              <option value="">{en ? 'Client, no single case' : 'Cliente, sem processo'}</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}
            </select>
          </Field>
          <Field label={en ? 'What it was for' : 'Para quê'} span><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {error && <div className="alert">{error}</div>}
          <div className="form-actions">
            <button className="btn" type="button" onClick={() => void save('disponibilizado')}>{en ? 'Client paid in' : 'Cliente disponibilizou'}</button>
            <button className="btn ghost" type="button" onClick={() => void save('uso')}>{en ? 'Record use' : 'Registar uso'}</button>
            <button className="btn ghost" type="button" onClick={() => void save('acrescentado')}>{en ? 'Firm added' : 'Empresa acrescentou'}</button>
            <button className="btn ghost" type="button" onClick={() => void save('reembolso')}>{en ? 'Client repaid' : 'Cliente reembolsou'}</button>
          </div>
        </div>
      )}
      {moves.length === 0 ? <p className="muted">{en ? 'No provision yet.' : 'Ainda sem provisão.'}</p> : (
        <div className="table-wrap"><table className="cards">
          <thead><tr><th>{en ? 'Date' : 'Data'}</th><th>{en ? 'Movement' : 'Movimento'}</th><th>{en ? 'Amount' : 'Valor'}</th><th>{en ? 'What for' : 'Para quê'}</th></tr></thead>
          <tbody>{moves.map((m) => (
            <tr key={m.id}>
              <td data-label={en ? 'Date' : 'Data'}>{formatDate(m.date)}</td>
              <td data-label={en ? 'Movement' : 'Movimento'}>{m.kind === 'disponibilizado' ? (en ? 'Paid in' : 'Disponibilizado') : m.kind === 'uso' ? (en ? 'Used' : 'Usado') : m.kind === 'reembolso' ? (en ? 'Repaid' : 'Reembolsou') : (en ? 'Firm advanced' : 'Empresa adiantou')}</td>
              <td data-label={en ? 'Amount' : 'Valor'}>{formatMZN(m.amount)}</td>
              <td data-label={en ? 'What for' : 'Para quê'}>{m.note || '—'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
