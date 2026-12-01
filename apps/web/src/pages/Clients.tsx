import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ACTIVE_STATUSES, CLIENT_TYPES, PROVINCES, formatMZN, formatNUIT, formatDate, invoiceStatus, isValidEmail,
  isValidNUIT, isValidPhoneMZ, normalize, onlyDigits, useDb, usePermission, useStore, type Client,
} from '@adv/shared';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, caseTone, invoiceTone, useAsync, useDraft } from '../components/ui';
import { useI18n } from '../i18n';

const blank = (): Partial<Client> => ({ type: 'singular', status: 'Ativo', name: '', nuit: '', province: 'Sofala' });

export default function Clients() {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t } = useI18n();
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<Partial<Client> | null>(null);
  const [view, setView] = useState<Client | null>(null);

  const list = useMemo(() => {
    const n = normalize(q);
    return db.clients
      .filter((c) => (!type || c.type === type) && (!status || c.status === status) &&
        (!n || [c.name, c.nuit, c.phone, c.email].some((v) => normalize(v).includes(n))))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [db.clients, q, type, status]);

  return (
    <>
      <PageHeader title={t('clients_title')} subtitle={`${db.clients.length} ${t('clients_sub')}`}
        actions={can('clients', 'create') && <button className="btn" onClick={() => setEdit(blank())}>+ Novo cliente</button>} />
      <div className="toolbar">
        <Input placeholder="Pesquisar nome, NUIT, telefone ou e-mail…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ maxWidth: 190 }} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Todos os tipos</option>{CLIENT_TYPES.map((t) => <option key={t} value={t}>{t === 'singular' ? 'Pessoa singular' : 'Pessoa coletiva'}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os estados</option>{ACTIVE_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <Card>
        {list.length === 0 ? <Empty text="Nenhum cliente encontrado." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Nome / Denominação</th><th>Tipo</th><th>NUIT</th><th>Contacto</th><th>Local</th><th>Estado</th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id} className="click" onClick={() => setView(c)}>
                <td data-label="Nome"><strong>{c.name}</strong></td>
                <td data-label="Tipo">{c.type === 'singular' ? 'Singular' : 'Coletiva'}</td>
                <td data-label="NUIT">{formatNUIT(c.nuit)}</td>
                <td data-label="Contacto">{c.phone}<div className="muted">{c.email}</div></td>
                <td data-label="Local">{[c.city, c.province].filter(Boolean).join(', ')}</td>
                <td data-label="Estado"><Badge tone={c.status === 'Ativo' ? 'green' : 'neutral'}>{c.status}</Badge></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </Card>
      {view && <ClientDetail client={view} onClose={() => setView(null)} onEdit={() => { setEdit(view); setView(null); }} canEdit={can('clients', 'update')} />}
      {edit && <ClientForm initial={edit} onClose={() => setEdit(null)} onSaved={() => setEdit(null)} store={store} canDelete={can('clients', 'delete')} />}
    </>
  );
}

function ClientForm({ initial, onClose, onSaved, store, canDelete }: { initial: Partial<Client>; onClose: () => void; onSaved: () => void; store: ReturnType<typeof useStore>; canDelete: boolean }) {
  const [d, set] = useDraft<Partial<Client>>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, error, run } = useAsync();
  const coletiva = d.type === 'coletiva';

  function submit(e: FormEvent) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!d.name?.trim()) x.name = 'Obrigatório';
    if (!isValidNUIT(d.nuit ?? '')) x.nuit = 'NUIT deve ter 9 dígitos';
    if (d.phone && !isValidPhoneMZ(d.phone)) x.phone = 'Formato: +258 8X XXX XXXX';
    if (d.email && !isValidEmail(d.email)) x.email = 'E-mail inválido';
    setErrs(x);
    if (Object.keys(x).length) return;
    void run(async () => { await store.save('clients', { ...d, nuit: onlyDigits(d.nuit ?? '') }); onSaved(); });
  }

  return (
    <Modal title={d.id ? 'Editar cliente' : 'Novo cliente'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Tipo"><select className="input" value={d.type} onChange={(e) => set('type', e.target.value as Client['type'])}>
          <option value="singular">Pessoa singular</option><option value="coletiva">Pessoa coletiva / Empresa</option></select></Field>
        <Field label="Estado"><select className="input" value={d.status} onChange={(e) => set('status', e.target.value as Client['status'])}>{ACTIVE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label={coletiva ? 'Denominação / Razão social' : 'Nome completo'} error={errs.name} span><Input value={d.name ?? ''} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="NUIT (9 dígitos)" error={errs.nuit}><Input inputMode="numeric" maxLength={11} value={d.nuit ?? ''} onChange={(e) => set('nuit', e.target.value)} /></Field>
        <Field label="Telefone / WhatsApp" error={errs.phone}><Input placeholder="+258 84 000 0000" value={d.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="E-mail" error={errs.email} span><Input type="email" value={d.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Província"><select className="input" value={d.province ?? ''} onChange={(e) => set('province', e.target.value)}>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Cidade"><Input value={d.city ?? ''} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Bairro"><Input value={d.neighborhood ?? ''} onChange={(e) => set('neighborhood', e.target.value)} /></Field>
        <Field label="Avenida / Rua / Nº"><Input value={d.address ?? ''} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="Notas / Anotações" span><textarea className="input" value={d.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions">
          {d.id && canDelete && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Eliminar este cliente?')) void run(async () => { await store.remove('clients', d.id!); onSaved(); }); }}>Eliminar</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={busy}>{busy ? 'A guardar…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ClientDetail({ client, onClose, onEdit, canEdit }: { client: Client; onClose: () => void; onEdit: () => void; canEdit: boolean }) {
  const db = useDb();
  const cases = db.cases.filter((c) => c.clientId === client.id);
  const docs = db.documents.filter((d) => d.clientId === client.id);
  const invoices = db.invoices.filter((i) => i.clientId === client.id);
  return (
    <Modal title={client.name} onClose={onClose} wide>
      <div className="row gap between wrap" style={{ marginBottom: 12 }}>
        <div className="muted">NUIT {formatNUIT(client.nuit)} · {client.type === 'singular' ? 'Pessoa singular' : 'Pessoa coletiva'} · {client.phone} · {client.email}</div>
        <div className="row gap wrap"><Link className="btn small" to={`/provisao?cliente=${client.id}`}>Registar provisão</Link><Link className="btn ghost small" to={`/relatorio/${client.id}`}>Extrair relatório</Link>{canEdit && <button className="btn ghost small" onClick={onEdit}>Editar</button>}</div>
      </div>
      {client.notes && <p>{client.notes}</p>}
      <h3 style={{ margin: '14px 0 6px' }}>Processos ({cases.length})</h3>
      {cases.map((c) => <div className="list-item" key={c.id}><span>{c.number} — {c.area}</span><Badge tone={caseTone(c.status)}>{c.status}</Badge></div>)}
      <h3 style={{ margin: '14px 0 6px' }}>Faturas ({invoices.length})</h3>
      {invoices.map((i) => <div className="list-item" key={i.id}><span>{i.number} · {formatMZN(i.amount)} · vence {formatDate(i.dueDate)}</span><Badge tone={invoiceTone(invoiceStatus(i))}>{invoiceStatus(i)}</Badge></div>)}
      <h3 style={{ margin: '14px 0 6px' }}>Documentos ({docs.length})</h3>
      {docs.map((d) => <div className="list-item" key={d.id}><span>{d.name}</span><Badge>{d.category}</Badge></div>)}
    </Modal>
  );
}
