import { useMemo, useRef, useState } from 'react';
import { DOC_CATEGORIES, formatBytes, formatDate, normalize, useDb, usePermission, useStore, type DocCategory } from '@adv/shared';
import { Badge, Card, Empty, Field, Modal, PageHeader, useAsync } from '../components/ui';
import { useI18n } from '../i18n';

const readDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Falha ao ler o ficheiro')); r.readAsDataURL(f); });

export default function Documents() {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t } = useI18n();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [open, setOpen] = useState(false);
  const { error, run, setError } = useAsync();
  const who = (id?: string) => db.members.find((m) => m.id === id)?.name ?? '—';
  const list = useMemo(() => { const n = normalize(q); return db.documents.filter((d) => (!cat || d.category === cat) && (!n || normalize(d.name).includes(n) || normalize(db.clients.find((c) => c.id === d.clientId)?.name).includes(n) || normalize(db.members.find((m) => m.id === d.uploadedBy)?.name).includes(n))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }, [db.documents, db.clients, db.members, q, cat]);

  async function download(path: string, name: string) {
    setError('');
    await run(async () => { const url = await store.getDownloadUrl(path); const a = document.createElement('a'); a.href = url; a.download = name; a.target = '_blank'; a.rel = 'noopener'; a.click(); });
  }

  return (
    <>
      <PageHeader title={t('docs_title')} subtitle={`${db.documents.length} documento(s) da equipa, de qualquer advogado, sem exceção.`}
        actions={can('documents', 'create') && <button className="btn" onClick={() => setOpen(true)}>+ Carregar documento</button>} />
      <div className="toolbar">
        <input className="input" placeholder="Pesquisar documento ou cliente…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ maxWidth: 190 }} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {error && <div className="alert" style={{ marginBottom: 10 }}>{error}</div>}
      <Card>
        {list.length === 0 ? <Empty text="Nenhum documento." /> : (
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>Nome</th><th>Categoria</th><th>Cliente / Processo</th><th>Enviado por</th><th>Data</th><th>Tamanho</th><th>Versão</th><th /></tr></thead>
            <tbody>{list.map((d) => (
              <tr key={d.id}>
                <td data-label="Nome"><strong>{d.name}</strong></td><td data-label="Categoria"><Badge>{d.category}</Badge></td>
                <td data-label="Cliente">{db.clients.find((c) => c.id === d.clientId)?.name ?? '—'}<div className="muted">{db.cases.find((c) => c.id === d.caseId)?.number}</div></td>
                <td data-label="Enviado por">{who(d.uploadedBy)}</td><td data-label="Data">{formatDate(d.createdAt)}</td><td data-label="Tamanho">{formatBytes(d.size)}</td><td data-label="Versão">v{d.version}</td>
                <td data-label="Ações" className="row gap"><button className="btn ghost small" onClick={() => download(d.storagePath, d.name)}>Descarregar</button>
                  {can('documents', 'delete') && <button className="btn ghost small" onClick={() => { if (confirm('Eliminar documento?')) void run(() => store.remove('documents', d.id)); }}>✕</button>}</td>
              </tr>))}</tbody>
          </table></div>)}
      </Card>
      {open && <UploadModal onClose={() => setOpen(false)} />}
    </>
  );
}

function UploadModal({ onClose }: { onClose: () => void }) {
  const db = useDb(); const store = useStore();
  const ref = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<DocCategory>('Outros');
  const [clientId, setClientId] = useState(''); const [caseId, setCaseId] = useState('');
  const { busy, error, run } = useAsync();
  return (
    <Modal title="Carregar documento" onClose={onClose}>
      <div className="form">
        <Field label="Ficheiro (PDF, DOCX, imagens…)" span><input ref={ref} type="file" className="input" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.xlsx,.txt" /></Field>
        <Field label="Categoria"><select className="input" value={category} onChange={(e) => setCategory(e.target.value as DocCategory)}>{DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Cliente"><select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">—</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Processo" span><select className="input" value={caseId} onChange={(e) => setCaseId(e.target.value)}><option value="">—</option>{db.cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}</select></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions">
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={busy} onClick={() => run(async () => {
            const f = ref.current?.files?.[0]; if (!f) throw new Error('Selecione um ficheiro.');
            if (f.size > 20 * 1024 * 1024) throw new Error('Ficheiro acima de 20 MB.');
            const dataUrl = store.provider.mode === 'demo' ? await readDataUrl(f) : undefined;
            await store.uploadDocument({ name: f.name, mimeType: f.type, size: f.size, dataUrl, blob: f }, { category, clientId: clientId || undefined, caseId: caseId || undefined });
            onClose();
          })}>{busy ? 'A enviar…' : 'Carregar'}</button>
        </div>
      </div>
    </Modal>
  );
}
