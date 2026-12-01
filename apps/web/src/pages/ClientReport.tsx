import { Link, useParams } from 'react-router-dom';
import {
  PARTY_LABEL, clientDossier, formatDate, formatDateTime, formatMZN, formatNUIT, invoiceStatus, useDb,
} from '@adv/shared';
import { Badge, Empty, PageHeader, caseTone, invoiceTone } from '../components/ui';
import ClientProvision from '../components/ClientProvision';
import { caseStatusSections } from '../caseStatusReport';
import { exportExcel, exportPdf, type DocLang, type DocSection } from '../exportDoc';
import { useI18n } from '../i18n';

export default function ClientReport() {
  const { clientId = '' } = useParams();
  const db = useDb();
  const { lang } = useI18n();
  const report = clientDossier(db, clientId);
  if (!report) return <Empty text="Cliente não encontrado." />;
  const { client, cases, events, invoices, documents, timeline, owedTotal, paidTotal } = report;
  const lawyer = (ids: string[]) => ids.map((id) => db.members.find((m) => m.id === id)?.name).filter(Boolean).join(', ') || '—';
  const title = `Dossier · ${client.name}`;
  const sections = (): DocSection[] => [
    { heading: 'Identificação', rows: [['Campo', 'Valor'], ['Nome', client.name], ['NUIT', formatNUIT(client.nuit)], ['Tipo', client.type === 'singular' ? 'Pessoa singular' : 'Pessoa coletiva'], ['Telefone', client.phone ?? ''], ['E-mail', client.email ?? ''], ['Província', client.province ?? ''], ['Cidade', client.city ?? ''], ['Morada', client.address ?? ''], ['Já pago (MZN)', paidTotal], ['Em dívida (MZN)', owedTotal]] },
    { heading: 'Processos', rows: [['Número', 'Estado', 'Tribunal', 'Área', 'Aberto', 'Valor (MZN)', 'Advogado', 'Dever do cliente', 'Dever do advogado'], ...cases.map((c) => [c.number, c.status, c.court, c.area, formatDate(c.openedAt), c.value, lawyer(c.lawyerIds), c.clientDuty ?? '', c.lawyerDuty ?? ''])] },
    { heading: 'Prazos, pronúncias e custos', rows: [['Título', 'Tipo', 'Data', 'Quem cumpre', 'Alerta (dias)', 'Valor (MZN)', 'Estado', 'Notas'], ...events.map((e) => [e.title, e.type, formatDate(e.startAt), e.party ? PARTY_LABEL[e.party] : '', e.alertDays ?? '', e.amount ?? '', e.done ? 'Cumprido' : 'Por cumprir', e.notes ?? ''])] },
    { heading: 'Faturas', rows: [['Número', 'Valor (MZN)', 'Emissão', 'Vencimento', 'Estado', 'Paga em'], ...invoices.map((i) => [i.number, i.amount, formatDate(i.issueDate), formatDate(i.dueDate), invoiceStatus(i), i.paidAt ? formatDate(i.paidAt) : ''])] },
    { heading: 'Andamentos', rows: [['Data', 'Processo', 'Título', 'Descrição'], ...timeline.map((e) => [formatDate(e.date), cases.find((c) => c.id === e.caseId)?.number ?? '', e.title, e.description ?? ''])] },
    { heading: 'Documentos', rows: [['Nome', 'Categoria'], ...documents.map((d) => [d.name, d.category])] },
  ];

  return (
    <article className="report">
      <PageHeader title={`Relatório · ${client.name}`} subtitle={`Extraído em ${formatDateTime(new Date().toISOString())} · Moreira Rêgo Advogado`}
        actions={<div className="no-print row gap">
          <Link className="btn ghost" to="/clientes">{lang === 'en' ? 'Back' : 'Voltar'}</Link>
          <button className="btn ghost" onClick={() => exportPdf(title, sections())}>PDF</button>
          <button className="btn" onClick={() => exportExcel(`dossier-${client.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.xls`, title, sections())}>Excel</button>
          <button className="btn ghost" onClick={() => { const r = caseStatusSections(db, client, 'pt'); void exportPdf(r.title, r.sections, 'pt'); }}>Pendentes PT</button>
          <button className="btn ghost" onClick={() => { const r = caseStatusSections(db, client, 'en'); void exportPdf(r.title, r.sections, 'en'); }}>Pending EN</button>
          <button className="btn" onClick={() => { const docLang: DocLang = lang; const r = caseStatusSections(db, client, docLang); void exportExcel(`pendentes-${client.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.xls`, r.title, r.sections, docLang); }}>Excel {lang === 'en' ? 'pending' : 'pendentes'}</button>
        </div>} />
      <header className="letterhead">
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Moreira Rêgo" />
        <div><strong>Moreira Rêgo Advogado</strong><div className="muted">Beira, Moçambique · {client.name}</div></div>
      </header>
      <section className="card">
        <h3>Identificação</h3>
        <p>NUIT {formatNUIT(client.nuit)} · {client.type === 'singular' ? 'Pessoa singular' : 'Pessoa coletiva'}</p>
        <p className="muted">{[client.phone, client.email, client.province, client.city, client.address].filter(Boolean).join(' · ') || 'Sem contactos adicionais'}</p>
        <div className="grid g2" style={{ marginTop: 12 }}>
          <div className="stat"><div className="stat-label">Já pago</div><div className="stat-value">{formatMZN(paidTotal)}</div></div>
          <div className="stat"><div className="stat-label">Ainda em dívida</div><div className="stat-value">{formatMZN(owedTotal)}</div></div>
        </div>
      </section>
      <ClientProvision client={client} />
      <section className="card">
        <h3>Processos ({cases.length})</h3>
        {cases.length === 0 ? <Empty text="Sem processos." /> : cases.map((c) => (
          <div className="list-item" key={c.id}>
            <div>
              <strong>{c.number}</strong> <Badge tone={caseTone(c.status)}>{c.status}</Badge>
              <div className="muted">{c.court} · {c.area} · aberto em {formatDate(c.openedAt)} · valor {formatMZN(c.value)}</div>
              <div className="muted">Advogado: {lawyer(c.lawyerIds)}</div>
              {c.clientDuty && <div>Cliente: {c.clientDuty}</div>}
              {c.lawyerDuty && <div>Advogado: {c.lawyerDuty}</div>}
            </div>
          </div>
        ))}
      </section>
      <section className="card">
        <h3>Prazos, pronúncias e custos</h3>
        {events.length === 0 ? <Empty text="Sem datas programadas." /> : events.map((e) => (
          <div className="list-item" key={e.id}>
            <div>
              <strong>{e.title}</strong>
              <div className="muted">{e.type} · {formatDate(e.startAt)}{e.party ? ` · ${PARTY_LABEL[e.party]}` : ''}{e.alertDays ? ` · alerta a ${e.alertDays} dias` : ''}{e.amount ? ` · ${formatMZN(e.amount)}` : ''}</div>
            </div>
            <Badge tone={e.done ? 'green' : 'red'}>{e.done ? 'Cumprido' : 'Por cumprir'}</Badge>
          </div>
        ))}
      </section>
      <section className="card">
        <h3>Faturas</h3>
        {invoices.length === 0 ? <Empty text="Sem faturas." /> : invoices.map((i) => {
          const st = invoiceStatus(i);
          return <div className="list-item" key={i.id}><div><strong>{i.number}</strong><div className="muted">{formatMZN(i.amount)} · emitida {formatDate(i.issueDate)} · vence {formatDate(i.dueDate)}{i.paidAt ? ` · paga em ${formatDate(i.paidAt)}` : ''}</div></div><Badge tone={invoiceTone(st)}>{st}</Badge></div>;
        })}
      </section>
      <section className="card">
        <h3>Andamentos</h3>
        {timeline.length === 0 ? <Empty text="Sem andamentos." /> : timeline.map((e) => (
          <div className="list-item" key={e.id}><div><strong>{e.title}</strong><div className="muted">{formatDate(e.date)} · {cases.find((c) => c.id === e.caseId)?.number}{e.description ? ` · ${e.description}` : ''}</div></div></div>
        ))}
      </section>
      <section className="card">
        <h3>Documentos ({documents.length})</h3>
        {documents.length === 0 ? <Empty text="Sem documentos." /> : documents.map((d) => <div className="list-item" key={d.id}><span>{d.name}</span><Badge>{d.category}</Badge></div>)}
      </section>
    </article>
  );
}
