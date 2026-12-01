import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDate, formatMZN, provisionTotals, todayISO, useDb, usePermission, useStore, type ProvisionKind } from '@adv/shared';
import { Card, Empty, PageHeader } from '../components/ui';
import ClientProvision from '../components/ClientProvision';
import { exportExcel, exportPdf } from '../exportDoc';
import { officeProvisionSections } from '../provisionDoc';
import { useI18n } from '../i18n';

const KIND = {
  pt: { disponibilizado: 'Disponibilizou', uso: 'Uso', acrescentado: 'Empresa', reembolso: 'Reembolso' },
  en: { disponibilizado: 'Paid in', uso: 'Use', acrescentado: 'Firm', reembolso: 'Repaid' },
} as const;

export default function Provision() {
  const db = useDb();
  const store = useStore();
  const can = usePermission();
  const { lang } = useI18n();
  const en = lang === 'en';
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState<'' | ProvisionKind>('');
  const [span, setSpan] = useState<'hoje' | 'tudo'>('hoje');
  const clientId = params.get('cliente') ?? '';
  const client = db.clients.find((c) => c.id === clientId);
  const office = provisionTotals(db.provisionMoves);
  const balances = useMemo(() => db.clients.map((c) => ({
    client: c,
    ...provisionTotals(db.provisionMoves.filter((m) => m.clientId === c.id)),
    count: db.provisionMoves.filter((m) => m.clientId === c.id).length,
  })).sort((a, b) => b.toRepay - a.toRepay || b.used - a.used || a.client.name.localeCompare(b.client.name)), [db.clients, db.provisionMoves]);
  const book = useMemo(() => db.provisionMoves.filter((m) => {
    if (clientId && m.clientId !== clientId) return false;
    if (kind && m.kind !== kind) return false;
    if (span === 'hoje' && m.date !== todayISO()) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [db.provisionMoves, clientId, kind, span]);

  function send(file: 'pdf' | 'xls') {
    const report = officeProvisionSections(db, lang === 'en' ? 'en' : 'pt');
    if (file === 'pdf') void exportPdf(report.title, report.sections, lang === 'en' ? 'en' : 'pt');
    else void exportExcel('provisao-escritorio.xls', report.title, report.sections, lang === 'en' ? 'en' : 'pt');
  }

  return (
    <>
      <PageHeader title={en ? 'Daily provision' : 'Provisão do dia'} subtitle={en ? 'Copies, travel, what the client paid in and what the firm advanced' : 'Cópias, deslocações, o que o cliente disponibilizou e o que a empresa adiantou'}
        actions={<div className="row gap wrap">
          <button type="button" className="btn ghost" onClick={() => send('pdf')}>PDF</button>
          <button className="btn" onClick={() => send('xls')}>Excel</button>
        </div>} />
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="stat-label">{en ? 'Clients made available' : 'Clientes disponibilizaram'}</div><div className="stat-value">{formatMZN(office.deposited)}</div></div>
        <div className="stat"><div className="stat-label">{en ? 'Used' : 'Já usado'}</div><div className="stat-value">{formatMZN(office.used)}</div></div>
        <div className="stat"><div className="stat-label">{en ? 'Still owed to the firm' : 'Ainda devido à empresa'}</div><div className="stat-value">{formatMZN(office.toRepay)}</div></div>
      </div>
      <ClientProvision client={client} onClient={(id) => setParams(id ? { cliente: id } : {})} history={false} />
      <Card title={en ? 'Balance of each client' : 'Saldo de cada cliente'}>
        <div className="table-wrap"><table className="cards">
          <thead><tr>
            <th>{en ? 'Client' : 'Cliente'}</th><th>{en ? 'Paid in' : 'Disponibilizou'}</th><th>{en ? 'Used' : 'Usado'}</th>
            <th>{en ? 'Left' : 'Ainda disponível'}</th><th>{en ? 'Firm' : 'Empresa'}</th><th>{en ? 'Repaid' : 'Reembolsou'}</th><th>{en ? 'Owes' : 'Ainda deve'}</th>
          </tr></thead>
          <tbody>{balances.map((row) => (
            <tr key={row.client.id} className="click" onClick={() => setParams({ cliente: row.client.id })}>
              <td data-label={en ? 'Client' : 'Cliente'}><strong>{row.client.name}</strong>{row.count === 0 && <div className="muted">{en ? 'No movement' : 'Sem movimentos'}</div>}</td>
              <td data-label={en ? 'Paid in' : 'Disponibilizou'}>{formatMZN(row.deposited)}</td>
              <td data-label={en ? 'Used' : 'Usado'}>{formatMZN(row.used)}</td>
              <td data-label={en ? 'Left' : 'Ainda disponível'}>{formatMZN(row.clientLeft)}</td>
              <td data-label={en ? 'Firm' : 'Empresa'}>{formatMZN(row.advanced)}</td>
              <td data-label={en ? 'Repaid' : 'Reembolsou'}>{formatMZN(row.repaid)}</td>
              <td data-label={en ? 'Owes' : 'Ainda deve'}>{formatMZN(row.toRepay)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </Card>
      <Card title={span === 'hoje' ? (en ? "Today's book" : 'Livro de hoje') : (en ? 'Full book' : 'Livro completo')}>
        <div className="toolbar">
          <button className={span === 'hoje' ? 'btn small' : 'btn ghost small'} type="button" onClick={() => setSpan('hoje')}>{en ? 'Today' : 'Hoje'}</button>
          <button className={span === 'tudo' ? 'btn small' : 'btn ghost small'} type="button" onClick={() => setSpan('tudo')}>{en ? 'Everything' : 'Tudo'}</button>
          <select className="input" style={{ maxWidth: 220 }} value={kind} onChange={(e) => setKind(e.target.value as '' | ProvisionKind)}>
            <option value="">{en ? 'All movements' : 'Todos os movimentos'}</option>
            <option value="disponibilizado">{en ? 'Paid in' : 'Disponibilizou'}</option>
            <option value="uso">{en ? 'Use' : 'Uso'}</option>
            <option value="acrescentado">{en ? 'Firm added' : 'Empresa acrescentou'}</option>
            <option value="reembolso">{en ? 'Repaid' : 'Reembolso'}</option>
          </select>
        </div>
        {book.length === 0 ? <Empty text={en ? 'Nothing in this view.' : 'Nada nesta vista.'} /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>{en ? 'Date' : 'Data'}</th><th>{en ? 'Client' : 'Cliente'}</th><th>{en ? 'Movement' : 'Movimento'}</th><th>{en ? 'Case' : 'Processo'}</th><th>{en ? 'Amount' : 'Valor'}</th><th>{en ? 'What for' : 'Para quê'}</th><th>{en ? 'By' : 'Por'}</th>{can('provision', 'delete') && <th />}</tr></thead>
            <tbody>{book.map((m) => (
              <tr key={m.id}>
                <td data-label={en ? 'Date' : 'Data'}>{formatDate(m.date)}</td>
                <td data-label={en ? 'Client' : 'Cliente'}>{db.clients.find((c) => c.id === m.clientId)?.name ?? '—'}</td>
                <td data-label={en ? 'Movement' : 'Movimento'}>{KIND[lang][m.kind]}</td>
                <td data-label={en ? 'Case' : 'Processo'}>{db.cases.find((c) => c.id === m.caseId)?.number ?? '—'}</td>
                <td data-label={en ? 'Amount' : 'Valor'}>{formatMZN(m.amount)}</td>
                <td data-label={en ? 'What for' : 'Para quê'}>{m.note || '—'}</td>
                <td data-label={en ? 'By' : 'Por'}>{db.members.find((member) => member.id === m.authorId)?.name ?? '—'}</td>
                {can('provision', 'delete') && <td data-label=""><button className="btn ghost small" type="button" onClick={() => { if (confirm(en ? 'Remove this line?' : 'Retirar esta linha?')) void store.remove('provisionMoves', m.id); }}>{en ? 'Undo' : 'Anular'}</button></td>}
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
