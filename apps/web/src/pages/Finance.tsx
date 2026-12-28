import { useMemo, useState, type FormEvent } from 'react';
import {
  PERIOD_LABEL, clientDebts, dashboardMetrics, formatCompactMZN, formatDate, formatDateTime, formatMZN, invoiceStatus, monthlySeries, parseMZN,
  daysUntil, periodRange, todayISO, addDays, useDb, usePermission, useStore, type Invoice, type PeriodPreset, type Transaction,
} from '@adv/shared';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Stat, invoiceTone, useAsync, useDraft } from '../components/ui';
import { useI18n } from '../i18n';

export default function Finance() {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t } = useI18n();
  const [tab, setTab] = useState<'faturas' | 'movimentos'>('faturas');
  const [period, setPeriod] = useState<PeriodPreset>('ano');
  const [inv, setInv] = useState<Partial<Invoice> | null>(null);
  const [tx, setTx] = useState<Partial<Transaction> | null>(null);
  const { error, run } = useAsync();
  const m = useMemo(() => dashboardMetrics(db, periodRange(period)), [db, period]);
  const series = useMemo(() => monthlySeries(db, 12), [db]);
  const client = (id?: string) => db.clients.find((c) => c.id === id)?.name ?? '—';
  const writable = can('finance', 'create');
  const range = periodRange(period);
  const txs = db.transactions.filter((t) => t.date >= range.from && t.date <= range.to).sort((a, b) => b.date.localeCompare(a.date));
  const debts = useMemo(() => clientDebts(db), [db]);

  return (
    <>
      <PageHeader title={t('fin_title')} subtitle={t('fin_sub')}
        actions={<>
          <select className="input" value={period} onChange={(e) => setPeriod(e.target.value as PeriodPreset)}>{(Object.keys(PERIOD_LABEL) as PeriodPreset[]).map((p) => <option key={p} value={p}>{PERIOD_LABEL[p]}</option>)}</select>
          {writable && <button className="btn gold" onClick={() => setTx({ type: 'despesa', date: todayISO(), category: 'Outros' })}>+ Movimento</button>}
          {writable && <button className="btn" onClick={() => setInv({ issueDate: todayISO(), dueDate: addDays(todayISO(), 30), status: 'Pendente de Pagamento' })}>+ Fatura</button>}
        </>} />
      <Card title="Planilha de clientes sem pagar" actions={<span className="muted">{debts.length === 0 ? 'Nenhuma dívida em aberto' : `${debts.length} cliente(s)`}</span>}>
        {debts.length === 0 ? <Empty text="Todos os clientes com fatura estão em dia." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Cliente</th><th>Faturas</th><th>Valor em dívida</th><th>Devia pagar até</th><th>Dias sem pagar</th><th>Dias após o vencimento</th><th>Estado</th><th>Advogado</th><th /></tr></thead>
            <tbody>{debts.map((d) => {
              const oldest = d.invoices[0];
              const late = Math.max(0, -daysUntil(d.oldestDue));
              const openDays = oldest ? Math.max(0, -daysUntil(oldest.issueDate)) : 0;
              const overdue = d.invoices.some((i) => invoiceStatus(i) === 'Vencido');
              return (
                <tr key={d.client.id} className="debt">
                  <td data-label="Cliente"><strong>{d.client.name}</strong><div className="muted">{d.client.phone ?? d.client.email ?? 'Sem contacto'}</div></td>
                  <td data-label="Faturas">{d.invoices.map((i) => `${i.number} · ${formatMZN(i.amount)} · vence ${formatDate(i.dueDate)}`).join(' | ')}</td>
                  <td data-label="Valor em dívida"><strong>{formatMZN(d.total)}</strong>{d.overdue ? <div className="muted">Vencido {formatMZN(d.overdue)}</div> : null}</td>
                  <td data-label="Devia pagar até">{formatDate(d.oldestDue)}</td>
                  <td data-label="Dias sem pagar">{openDays}</td>
                  <td data-label="Dias após o vencimento">{late}</td>
                  <td data-label="Estado"><Badge tone={overdue ? 'red' : 'amber'}>{overdue ? 'Vencido' : 'Pendente de Pagamento'}</Badge></td>
                  <td data-label="Advogado">{d.lawyers}</td>
                  <td data-label="Ações">{can('finance', 'update') && oldest && <button className="btn small" onClick={() => run(() => store.markInvoicePaid(oldest))}>Marcar paga {oldest.number}</button>}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Card>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat label="Receita total" value={formatMZN(m.revenue)} tone="green" />
        <Stat label="Despesas totais" value={formatMZN(m.expenses)} tone="amber" />
        <Stat label="Saldo líquido" value={formatMZN(m.net)} tone={m.net >= 0 ? 'green' : 'red'} />
        <Stat label="A receber" value={formatMZN(m.pending)} hint={m.overdueInvoices ? `${m.overdueInvoices} fatura(s) vencida(s)` : 'Sem faturas vencidas'} tone={m.overdueInvoices ? 'red' : undefined} />
      </div>
      <div className="grid g2">
        <Card title="Receitas vs. Despesas (12 meses)"><ResponsiveContainer width="100%" height={240}><BarChart data={series}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" /><YAxis tickFormatter={formatCompactMZN} width={60} /><Tooltip formatter={(v: number) => formatMZN(v)} /><Legend /><Bar dataKey="receitas" name="Receitas" fill="#7b5cff" radius={[6, 6, 0, 0]} /><Bar dataKey="despesas" name="Despesas" fill="#49b4ff" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></Card>
        <Card title="Evolução do saldo mensal"><ResponsiveContainer width="100%" height={240}><LineChart data={series}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" /><YAxis tickFormatter={formatCompactMZN} width={60} /><Tooltip formatter={(v: number) => formatMZN(v)} /><Line type="monotone" dataKey="saldo" name="Saldo" stroke="#7b5cff" strokeWidth={2} dot={{ r: 3, fill: '#7b5cff' }} /></LineChart></ResponsiveContainer></Card>
      </div>
      <div className="tabs"><button className={tab === 'faturas' ? 'on' : ''} onClick={() => setTab('faturas')}>Faturas</button><button className={tab === 'movimentos' ? 'on' : ''} onClick={() => setTab('movimentos')}>Movimentos</button></div>
      {error && <div className="alert" style={{ marginBottom: 10 }}>{error}</div>}
      <Card>
        {tab === 'faturas' ? (db.invoices.length === 0 ? <Empty text="Sem faturas." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Nº</th><th>Cliente</th><th>Processo</th><th>Valor</th><th>Emissão</th><th>Vencimento</th><th>Estado</th><th /></tr></thead>
            <tbody>{[...db.invoices].sort((a, b) => b.issueDate.localeCompare(a.issueDate)).map((i) => { const s = invoiceStatus(i); return (
              <tr key={i.id}><td data-label="Nº"><strong>{i.number}</strong></td><td data-label="Cliente">{client(i.clientId)}</td><td data-label="Processo">{db.cases.find((c) => c.id === i.caseId)?.number ?? '—'}</td><td data-label="Valor">{formatMZN(i.amount)}</td><td data-label="Emissão">{formatDate(i.issueDate)}</td><td data-label="Vencimento">{formatDate(i.dueDate)}</td><td data-label="Estado"><Badge tone={invoiceTone(s)}>{s}</Badge>{db.activity.filter((a) => a.entity === 'invoices' && a.entityId === i.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1).map((a) => <div className="muted" key={a.id}>{a.from ? `${a.from} → ${a.to}` : a.to} · {db.members.find((m) => m.id === a.authorId)?.name ?? 'Utilizador'} · {formatDateTime(a.at)}</div>)}</td>
                <td data-label="Ações" className="row gap">{s !== 'Pago' && can('finance', 'update') && <button className="btn small" onClick={() => run(() => store.markInvoicePaid(i))}>Marcar paga</button>}
                  {can('finance', 'update') && s !== 'Pago' && <button className="btn ghost small" onClick={() => setInv(i)}>Editar</button>}</td></tr>); })}</tbody>
          </table></div>)) : (txs.length === 0 ? <Empty text="Sem movimentos no período." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th>Valor</th></tr></thead>
            <tbody>{txs.map((t) => (<tr key={t.id}><td data-label="Data">{formatDate(t.date)}</td><td data-label="Descrição">{t.description}</td><td data-label="Categoria">{t.category}</td><td data-label="Tipo"><Badge tone={t.type === 'receita' ? 'green' : 'amber'}>{t.type === 'receita' ? 'Entrada' : 'Saída'}</Badge></td><td data-label="Valor" style={{ color: t.type === 'receita' ? 'var(--green)' : 'var(--red)' }}>{t.type === 'receita' ? '+' : '-'}{formatMZN(t.amount)}</td></tr>))}</tbody>
          </table></div>))}
      </Card>
      {inv && <InvoiceForm initial={inv} onClose={() => setInv(null)} />}
      {tx && <TxForm initial={tx} onClose={() => setTx(null)} />}
    </>
  );
}

function nextInvoiceNumber(invoices: Invoice[]) {
  const year = todayISO().slice(0, 4);
  const used = invoices.map((i) => {
    const m = i.number.match(new RegExp(`^FT-${year}/(\\d+)$`));
    return m ? Number(m[1]) : 0;
  });
  return `FT-${year}/${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}

function InvoiceForm({ initial, onClose }: { initial: Partial<Invoice>; onClose: () => void }) {
  const db = useDb(); const store = useStore();
  const [d, set] = useDraft<Partial<Invoice>>({ ...initial, number: initial.number ?? nextInvoiceNumber(db.invoices) });
  const [amount, setAmount] = useState(String(initial.amount ?? '').replace('.', ','));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, error, run } = useAsync();
  function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {};
    if (!d.number?.trim()) x.number = 'Indique o número';
    if (!d.clientId) x.clientId = 'Selecione o cliente'; if (parseMZN(amount) <= 0) x.amount = 'Valor inválido';
    if (!d.issueDate) x.issueDate = 'Indique a emissão'; if (!d.dueDate) x.dueDate = 'Indique o vencimento';
    setErrs(x); if (Object.keys(x).length) return;
    void run(async () => {
      await store.save('invoices', {
        ...d, number: d.number!.trim(), amount: parseMZN(amount),
        status: d.status === 'Pago' ? 'Pago' : 'Pendente de Pagamento',
      });
      onClose();
    });
  }
  const cases = db.cases.filter((c) => !d.clientId || c.clientId === d.clientId);
  const unpaid = !d.id && d.clientId ? db.invoices.filter((i) => i.clientId === d.clientId && invoiceStatus(i) !== 'Pago') : [];
  return (
    <Modal title={d.id ? 'Editar fatura' : 'Nova fatura'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Nº da fatura" error={errs.number}><Input value={d.number ?? ''} onChange={(e) => set('number', e.target.value)} /></Field>
        <Field label="Valor (MZN)" error={errs.amount}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Cliente" error={errs.clientId}><select className="input" value={d.clientId ?? ''} onChange={(e) => { set('clientId', e.target.value); set('caseId', undefined); }}><option value="">Selecione…</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Processo"><select className="input" value={d.caseId ?? ''} onChange={(e) => set('caseId', e.target.value || undefined)}><option value="">—</option>{cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}</select></Field>
        <Field label="Emissão" error={errs.issueDate}><Input type="date" value={d.issueDate ?? ''} onChange={(e) => set('issueDate', e.target.value)} /></Field>
        <Field label="Vencimento" error={errs.dueDate}><Input type="date" value={d.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} /></Field>
        <Field label="Descrição" span><Input value={d.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
        {unpaid.length > 0 && <div className="alert span2">Este cliente ainda não pagou {unpaid.length === 1 ? 'a fatura anterior' : `${unpaid.length} faturas`}: {unpaid.map((i) => `${i.number}, ${formatMZN(i.amount)}, devia ser paga até ${formatDate(i.dueDate)} (${invoiceStatus(i)})`).join('; ')}. Pode criar esta fatura na mesma.</div>}
        {error && <div className="alert">{error}</div>}
        <div className="form-actions"><button type="button" className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" disabled={busy}>Guardar</button></div>
      </form>
    </Modal>
  );
}

function TxForm({ initial, onClose }: { initial: Partial<Transaction>; onClose: () => void }) {
  const db = useDb(); const store = useStore();
  const [d, set] = useDraft<Partial<Transaction>>(initial);
  const [amount, setAmount] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, error, run } = useAsync();
  function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {};
    if (!d.description?.trim()) x.description = 'Obrigatório'; if (parseMZN(amount) <= 0) x.amount = 'Valor inválido';
    setErrs(x); if (Object.keys(x).length) return;
    void run(async () => { await store.save('transactions', { ...d, amount: parseMZN(amount) }); onClose(); });
  }
  return (
    <Modal title="Novo movimento" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Tipo"><select className="input" value={d.type} onChange={(e) => set('type', e.target.value as Transaction['type'])}><option value="receita">Entrada (receita)</option><option value="despesa">Saída (despesa)</option></select></Field>
        <Field label="Valor (MZN)" error={errs.amount}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Descrição" error={errs.description} span><Input value={d.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="Categoria"><Input value={d.category ?? ''} onChange={(e) => set('category', e.target.value)} placeholder="Honorários, Pessoal, Custas…" /></Field>
        <Field label="Data"><Input type="date" value={d.date ?? ''} onChange={(e) => set('date', e.target.value)} /></Field>
        {d.type === 'receita' && <Field label="Atribuir ao advogado" span><select className="input" value={d.memberId ?? ''} onChange={(e) => set('memberId', e.target.value || undefined)}><option value="">—</option>{db.members.filter((m) => m.role !== 'administrativo').map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>}
        {error && <div className="alert">{error}</div>}
        <div className="form-actions"><button type="button" className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" disabled={busy}>Guardar</button></div>
      </form>
    </Modal>
  );
}
