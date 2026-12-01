import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AREAS, CASE_STATUSES, PARTY_LABEL, formatDate, formatDateTime, formatMZN, normalize, parseMZN, todayISO, useDb, usePermission, useStore,
  type Case,
} from '@adv/shared';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, caseTone, useAsync, useDraft } from '../components/ui';
import { useI18n } from '../i18n';
const CaseImport = lazy(() => import('./CaseImport'));

const blank = (): Partial<Case> => ({ area: 'Cível', status: 'Aberto', lawyerIds: [], value: 0, openedAt: todayISO(), number: '', court: '' });

export default function Cases() {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [area, setArea] = useState(''); const [clientId, setClientId] = useState('');
  const { t } = useI18n();
  const [edit, setEdit] = useState<Partial<Case> | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);
  const clientName = (id: string) => db.clients.find((c) => c.id === id)?.name ?? '—';
  const lawyers = db.members.filter((m) => m.role === 'advogado' || m.role === 'administrador');
  const names = (ids: string[]) => ids.map((i) => db.members.find((m) => m.id === i)?.name).filter(Boolean).join(', ');

  const list = useMemo(() => {
    const n = normalize(q);
    return db.cases.filter((c) => (!status || c.status === status) && (!area || c.area === area) && (!clientId || c.clientId === clientId) &&
      (!n || [c.number, c.court, c.judge, clientName(c.clientId)].some((v) => normalize(v).includes(n))))
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }, [db.cases, db.clients, q, status, area, clientId]);

  const view = db.cases.find((c) => c.id === viewId);

  return (
    <>
      <PageHeader title={t('cases_title')} subtitle={`${db.cases.filter((c) => c.status !== 'Encerrado').length} ${t('cases_sub')} · ${db.cases.length} ${t('cases_total')}`}
        actions={can('cases', 'create') && <>
          <button className="btn ghost" onClick={() => setImportOpen(true)}>{t('import')}</button>
          <button className="btn" onClick={() => setEdit(blank())}>{t('new_case')}</button>
        </>} />
      <div className="toolbar">
        <Input placeholder={t('cases_search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ maxWidth: 220 }} value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">{t('all_clients')}</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input" style={{ maxWidth: 170 }} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">{t('all_status')}</option>{CASE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input" style={{ maxWidth: 200 }} value={area} onChange={(e) => setArea(e.target.value)}><option value="">{t('all_areas')}</option>{AREAS.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <Card>
        {list.length === 0 ? <Empty text="Nenhum caso encontrado." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Nº Processo</th><th>Cliente</th><th>Tribunal</th><th>Área</th><th>Valor da causa</th><th>Responsável</th><th>Estado</th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id} className="click" onClick={() => setViewId(c.id)}>
                <td data-label="Processo"><strong>{c.number}</strong></td><td data-label="Cliente">{clientName(c.clientId)}</td><td data-label="Tribunal">{c.court}</td><td data-label="Área">{c.area}</td>
                <td data-label="Valor">{formatMZN(c.value)}</td><td data-label="Responsável">{names(c.lawyerIds)}</td>
                <td data-label="Estado" onClick={(e) => e.stopPropagation()}>{can('cases', 'update') ? (
                  <select className="input" value={c.status} onChange={(e) => store.save('cases', { id: c.id, status: e.target.value as Case['status'] })}>{CASE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                ) : <Badge tone={caseTone(c.status)}>{c.status}</Badge>}</td>
              </tr>))}</tbody>
          </table></div>)}
      </Card>
      {view && <CaseDetail c={view} onClose={() => setViewId(null)} onEdit={() => { setEdit(view); setViewId(null); }} />}
      {importOpen && <Suspense fallback={null}><CaseImport onClose={() => setImportOpen(false)} /></Suspense>}
      {edit && <CaseForm initial={edit} lawyers={lawyers} onClose={() => setEdit(null)} />}
    </>
  );
}

function CaseForm({ initial, lawyers, onClose }: { initial: Partial<Case>; lawyers: { id: string; name: string }[]; onClose: () => void }) {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [d, set] = useDraft<Partial<Case>>(initial);
  const [valueTxt, setValueTxt] = useState(String(initial.value ?? 0).replace('.', ','));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, error, run } = useAsync();
  const toggle = (id: string) => set('lawyerIds', d.lawyerIds?.includes(id) ? d.lawyerIds.filter((x) => x !== id) : [...(d.lawyerIds ?? []), id]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!d.number?.trim()) x.number = 'Obrigatório';
    if (!d.court?.trim()) x.court = 'Obrigatório';
    if (!d.clientId) x.clientId = 'Selecione o cliente';
    if (!d.lawyerIds?.length) x.lawyerIds = 'Escolha o advogado responsável. O processo precisa das duas partes.';
    setErrs(x); if (Object.keys(x).length) return;
    void run(async () => { await store.save('cases', { ...d, value: parseMZN(valueTxt) }); onClose(); });
  }
  return (
    <Modal title={d.id ? 'Editar caso' : 'Novo caso'} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <Field label="Número do processo" error={errs.number}><Input value={d.number ?? ''} onChange={(e) => set('number', e.target.value)} /></Field>
        <Field label="Estado"><select className="input" value={d.status} onChange={(e) => set('status', e.target.value as Case['status'])}>{CASE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Vara / Tribunal / Secção" error={errs.court} span><Input value={d.court ?? ''} onChange={(e) => set('court', e.target.value)} /></Field>
        <Field label="Juiz / Magistrado / Entidade"><Input value={d.judge ?? ''} onChange={(e) => set('judge', e.target.value)} /></Field>
        <Field label="Área do direito"><select className="input" value={d.area} onChange={(e) => set('area', e.target.value as Case['area'])}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Cliente" error={errs.clientId}><select className="input" value={d.clientId ?? ''} onChange={(e) => set('clientId', e.target.value)}><option value="">Selecione…</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Valor da causa (MZN)"><Input inputMode="decimal" value={valueTxt} onChange={(e) => setValueTxt(e.target.value)} /></Field>
        <Field label="Data de abertura"><Input type="date" value={d.openedAt ?? ''} onChange={(e) => set('openedAt', e.target.value)} /></Field>
        <Field label="Advogado responsável" error={errs.lawyerIds} span>
          <div className="row gap wrap">{lawyers.map((l) => (
            <label key={l.id} className="row" style={{ gap: 6 }}><input type="checkbox" checked={!!d.lawyerIds?.includes(l.id)} onChange={() => toggle(l.id)} />{l.name}</label>))}</div>
        </Field>
        <Field label="O que cabe ao cliente" span><textarea className="input" value={d.clientDuty ?? ''} onChange={(e) => set('clientDuty', e.target.value)} placeholder="Documentos, pagamentos ou confirmações do cliente" /></Field>
        <Field label="O que cabe ao advogado" span><textarea className="input" value={d.lawyerDuty ?? ''} onChange={(e) => set('lawyerDuty', e.target.value)} placeholder="Peças e pronúncias que o advogado tem de apresentar a tempo" /></Field>
        <Field label="Descrição" span><textarea className="input" value={d.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions">
          {d.id && can('cases', 'delete') && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Eliminar este caso?')) void run(async () => { await store.remove('cases', d.id!); onClose(); }); }}>Eliminar</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={busy}>{busy ? 'A guardar…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CaseDetail({ c, onClose, onEdit }: { c: Case; onClose: () => void; onEdit: () => void }) {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState('');
  const { busy, error, run } = useAsync();
  const events = db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const client = db.clients.find((x) => x.id === c.clientId);
  const tasks = db.tasks.filter((t) => t.caseId === c.id);
  const authorName = (id?: string) => db.members.find((m) => m.id === id)?.name;
  return (
    <Modal title={`Processo ${c.number}`} onClose={onClose} wide>
      <div className="row gap between wrap">
        <div><Badge tone={caseTone(c.status)}>{c.status}</Badge> <Badge tone="purple">{c.area}</Badge></div>
        <div className="row gap wrap">{client && <Link className="btn ghost small" to={`/relatorio/${client.id}`}>Relatório do cliente</Link>}{can('cases', 'update') && <button className="btn small" onClick={onEdit}>Editar</button>}</div>
      </div>
      <p><strong>{client?.name}</strong><br /><span className="muted">{c.court}{c.judge ? ` · ${c.judge}` : ''}</span></p>
      <p>Valor da causa: <strong>{formatMZN(c.value)}</strong> · Aberto em {formatDate(c.openedAt)}</p>
      {c.description && <p>{c.description}</p>}
      <div className="grid g2">
        <Card title="Cabe ao cliente"><p>{c.clientDuty || 'Ainda não foi descrito o que o cliente tem de cumprir.'}</p></Card>
        <Card title="Cabe ao advogado"><p>{c.lawyerDuty || 'Ainda não foi descrito o que o advogado tem de se pronunciar.'}</p></Card>
      </div>
      <h3 style={{ margin: '16px 0 10px' }}>Prazos, pronúncias e custos</h3>
      {db.events.filter((e) => e.caseId === c.id && e.type !== 'Reunião').length === 0 ? <p className="muted">Sem prazos ligados a este processo. Crie-os no calendário, com os dias de alerta.</p> : db.events.filter((e) => e.caseId === c.id && e.type !== 'Reunião').map((e) => (
        <div className="list-item" key={e.id}>
          <div><strong>{e.title}</strong><div className="muted">{e.type} · {formatDate(e.startAt)}{e.party ? ` · ${PARTY_LABEL[e.party]}` : ''}{e.alertDays ? ` · alerta a ${e.alertDays} dias` : ''}{e.amount ? ` · ${formatMZN(e.amount)}` : ''}</div></div>
          <Badge tone={e.done ? 'green' : 'red'}>{e.done ? 'Cumprido' : 'Por cumprir'}</Badge>
        </div>
      ))}
      <p className="muted">Tarefas associadas: {tasks.length} ({tasks.filter((t) => t.status !== 'Concluído').length} em aberto)</p>
      <h3 style={{ margin: '16px 0 10px' }}>Quem atualizou o estado</h3>
      {db.activity.filter((a) => a.entity === 'cases' && a.entityId === c.id).sort((a, b) => b.at.localeCompare(a.at)).length === 0
        ? <p className="muted">Ainda sem alterações de estado registadas nesta sessão.</p>
        : db.activity.filter((a) => a.entity === 'cases' && a.entityId === c.id).sort((a, b) => b.at.localeCompare(a.at)).map((a) => (
          <div className="list-item" key={a.id}><div><strong>{a.from ? `${a.from} → ${a.to}` : a.to}</strong><div className="muted">{db.members.find((m) => m.id === a.authorId)?.name ?? 'Utilizador'} · {formatDateTime(a.at)}</div></div></div>
        ))}
      <h3 style={{ margin: '16px 0 10px' }}>Linha do tempo / andamentos</h3>
      {can('cases', 'create') && (
        <form className="row gap wrap" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; void run(async () => { await store.save('caseEvents', { caseId: c.id, date: todayISO(), title, description: desc, authorId: store.getState().session?.id }); setTitle(''); setDesc(''); }); }}>
          <Input style={{ flex: 1, minWidth: 180 }} placeholder="Novo andamento / movimentação…" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input style={{ flex: 1, minWidth: 180 }} placeholder="Detalhes (opcional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <button className="btn" disabled={busy}>Adicionar</button>
        </form>)}
      {error && <div className="alert">{error}</div>}
      <div className="timeline">
        {events.length === 0 && <div className="muted">Sem andamentos registados.</div>}
        {events.map((e) => (<div className="t" key={e.id}><strong>{e.title}</strong><div className="muted">{formatDate(e.date)}{authorName(e.authorId) ? ` · ${authorName(e.authorId)}` : ''}</div>{e.description && <div>{e.description}</div>}</div>))}
      </div>
    </Modal>
  );
}
