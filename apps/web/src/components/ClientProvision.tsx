import { useState } from 'react';
import {
  PROVISION_PURPOSES, formatDate, formatMZN, provisionTotals, todayISO, useDb, usePermission, useStore,
  type Client, type ProvisionKind, type ProvisionPurpose,
} from '@adv/shared';
import { exportExcel, exportPdf, type DocLang } from '../exportDoc';
import { provisionSections } from '../provisionDoc';
import { useI18n } from '../i18n';
import { Field, Input } from './ui';

const PURPOSE_LABEL = {
  pt: { copias: 'Cópias', deslocamento: 'Deslocação', outro: 'Outro' },
  en: { copias: 'Copies', deslocamento: 'Travel', outro: 'Other' },
} as const;

const KIND_LABEL = {
  pt: { disponibilizado: 'Cliente disponibilizou', uso: 'Uso', acrescentado: 'Empresa acrescentou', reembolso: 'Cliente reembolsou' },
  en: { disponibilizado: 'Client paid in', uso: 'Use', acrescentado: 'Firm added', reembolso: 'Client repaid' },
} as const;

export default function ClientProvision({ client, onClient, history = true }: { client?: Client; onClient?: (id: string) => void; history?: boolean }) {
  const db = useDb();
  const store = useStore();
  const can = usePermission();
  const { lang } = useI18n();
  const en = lang === 'en';
  const moves = client ? db.provisionMoves.filter((m) => m.clientId === client.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)) : [];
  const totals = provisionTotals(moves);
  const editable = can('provision', 'create');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [purpose, setPurpose] = useState<ProvisionPurpose>('copias');
  const [caseId, setCaseId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const cases = client ? db.cases.filter((c) => c.clientId === client.id && c.status !== 'Encerrado') : [];

  function value() {
    const n = Number(amount.replace(/\s/g, '').replace(',', '.'));
    if (!client) { setError(en ? 'Choose the client first.' : 'Escolha primeiro o cliente.'); return 0; }
    if (!Number.isFinite(n) || n <= 0) { setError(en ? 'Enter an amount greater than zero.' : 'Indique um valor maior que zero.'); return 0; }
    setError('');
    return n;
  }

  async function save(kind: ProvisionKind) {
    const n = value();
    if (!n || !client) return;
    if ((kind === 'uso' || kind === 'acrescentado') && !note.trim()) {
      setError(en ? 'Write what it was used for.' : 'Escreva para que é que o valor foi usado.');
      return;
    }
    const authorId = store.getState().session?.id;
    const base = { clientId: client.id, caseId: caseId || undefined, date, authorId, note: note.trim() || undefined };
    let firm = 0;
    if (kind === 'uso') {
      const before = provisionTotals(moves);
      const fromClient = Math.min(n, before.clientLeft);
      firm = Math.max(0, n - fromClient - Math.max(0, before.available - before.clientLeft));
    }
    await store.save('provisionMoves', { ...base, kind, purpose, amount: n });
    if (firm > 0) {
      await store.save('provisionMoves', {
        ...base,
        kind: 'acrescentado',
        purpose,
        amount: firm,
        note: note.trim() || (en ? 'The client provision ran out. The firm advanced this amount.' : 'A provisão do cliente terminou. A empresa adiantou este valor.'),
      });
    }
    setAmount('');
    setNote('');
    setDone(firm > 0
      ? (en ? `Recorded ${formatMZN(n)}. The firm advanced ${formatMZN(firm)}.` : `Registado ${formatMZN(n)}. A empresa adiantou ${formatMZN(firm)}.`)
      : (en ? `Recorded: ${KIND_LABEL.en[kind]} · ${formatMZN(n)}` : `Registado: ${KIND_LABEL.pt[kind]} · ${formatMZN(n)}`));
  }

  function send(kind: 'pdf' | 'xls', docLang: DocLang) {
    if (!client) return;
    const report = provisionSections(db, client, docLang);
    const file = `provisao-${client.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`;
    if (kind === 'pdf') void exportPdf(report.title, report.sections, docLang);
    else void exportExcel(`${file}.xls`, report.title, report.sections, docLang);
  }

  return (
    <section className="card">
      <div className="row between gap wrap">
        <h3>{en ? 'Record a movement' : 'Registar movimento'}</h3>
        {client && <div className="row gap no-print">
          <button className="btn ghost small" type="button" onClick={() => send('pdf', 'pt')}>PDF PT</button>
          <button className="btn ghost small" type="button" onClick={() => send('pdf', 'en')}>PDF EN</button>
          <button className="btn small" type="button" onClick={() => send('xls', lang)}>Excel</button>
        </div>}
      </div>
      {onClient && (
        <div className="form" style={{ marginTop: 12 }}>
          <Field label={en ? 'Client' : 'Cliente'} span>
            <select className="input" value={client?.id ?? ''} onChange={(e) => { onClient(e.target.value); setCaseId(''); setDone(''); }}>
              <option value="">{en ? 'Choose…' : 'Escolher…'}</option>
              {db.clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
      )}
      {client && (
        <div className="grid g3" style={{ margin: '12px 0' }}>
          <div className="stat"><div className="stat-label">{en ? 'Made available' : 'Disponibilizou'}</div><div className="stat-value">{formatMZN(totals.deposited)}</div></div>
          <div className="stat"><div className="stat-label">{en ? 'Used' : 'Usado'}</div><div className="stat-value">{formatMZN(totals.used)}</div></div>
          <div className="stat"><div className="stat-label">{en ? 'Still from the client' : 'Ainda do cliente'}</div><div className="stat-value">{formatMZN(totals.clientLeft)}</div></div>
          <div className="stat"><div className="stat-label">{en ? 'Firm added' : 'Empresa acrescentou'}</div><div className="stat-value">{formatMZN(totals.advanced)}</div></div>
          <div className="stat"><div className="stat-label">{en ? 'Repaid' : 'Reembolsou'}</div><div className="stat-value">{formatMZN(totals.repaid)}</div></div>
          <div className="stat"><div className="stat-label">{en ? 'Still owes the firm' : 'Ainda deve à empresa'}</div><div className="stat-value">{formatMZN(totals.toRepay)}</div></div>
        </div>
      )}
      {editable && (
        <div className="form">
          <Field label={en ? 'Amount (MT)' : 'Valor (MT)'}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></Field>
          <Field label={en ? 'Date' : 'Data'}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={en ? 'Purpose' : 'Finalidade'}>
            <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value as ProvisionPurpose)}>
              {PROVISION_PURPOSES.map((item) => <option key={item} value={item}>{PURPOSE_LABEL[lang][item]}</option>)}
            </select>
          </Field>
          <Field label={en ? 'Case' : 'Processo'}>
            <select className="input" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              <option value="">{en ? 'No single case' : 'Sem processo'}</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}
            </select>
          </Field>
          <Field label={en ? 'What it was for' : 'Para quê'} span><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={en ? 'Copies of the file, travel to Beira…' : 'Cópias do processo, deslocação à Beira…'} /></Field>
          {error && <div className="alert">{error}</div>}
          {done && <div className="span2 live">{done}</div>}
          <div className="prov-actions span2">
            <button className="btn" type="button" onClick={() => void save('disponibilizado')}>{en ? 'Client paid in' : 'Cliente disponibilizou'}</button>
            <button className="btn" type="button" onClick={() => void save('uso')}>{en ? 'Record use' : 'Registar uso'}</button>
            <button className="btn" type="button" onClick={() => void save('acrescentado')}>{en ? 'Firm added' : 'Empresa acrescentou'}</button>
            <button className="btn" type="button" onClick={() => void save('reembolso')}>{en ? 'Client repaid' : 'Cliente reembolsou'}</button>
          </div>
        </div>
      )}
      {history && client && (moves.length === 0 ? <p className="muted">{en ? 'No movement yet for this client.' : 'Este cliente ainda não tem movimentos.'}</p> : (
        <div className="table-wrap" style={{ marginTop: 12 }}><table className="cards">
          <thead><tr><th>{en ? 'Date' : 'Data'}</th><th>{en ? 'Movement' : 'Movimento'}</th><th>{en ? 'Purpose' : 'Finalidade'}</th><th>{en ? 'Case' : 'Processo'}</th><th>{en ? 'Amount' : 'Valor'}</th><th>{en ? 'What for' : 'Para quê'}</th><th>{en ? 'By' : 'Por'}</th>{can('provision', 'delete') && <th />}</tr></thead>
          <tbody>{moves.map((m) => (
            <tr key={m.id}>
              <td data-label={en ? 'Date' : 'Data'}>{formatDate(m.date)}</td>
              <td data-label={en ? 'Movement' : 'Movimento'}>{KIND_LABEL[lang][m.kind]}</td>
              <td data-label={en ? 'Purpose' : 'Finalidade'}>{m.purpose ? PURPOSE_LABEL[lang][m.purpose] : '—'}</td>
              <td data-label={en ? 'Case' : 'Processo'}>{db.cases.find((c) => c.id === m.caseId)?.number ?? '—'}</td>
              <td data-label={en ? 'Amount' : 'Valor'}>{formatMZN(m.amount)}</td>
              <td data-label={en ? 'What for' : 'Para quê'}>{m.note || '—'}</td>
              <td data-label={en ? 'By' : 'Por'}>{db.members.find((member) => member.id === m.authorId)?.name ?? '—'}</td>
              {can('provision', 'delete') && <td data-label=""><button className="btn ghost small" type="button" onClick={() => { if (confirm(en ? 'Remove this line?' : 'Retirar esta linha?')) void store.remove('provisionMoves', m.id); }}>{en ? 'Undo' : 'Anular'}</button></td>}
            </tr>
          ))}</tbody>
        </table></div>
      ))}
    </section>
  );
}
