import { useState } from 'react';
import { todayISO, useDb, useStore } from '@adv/shared';
import { Modal, useAsync } from '../components/ui';
import { exportExcel } from '../exportDoc';
import { CASE_IMPORT_HEADERS, planCaseImport, readCaseFile, type CaseImportPlan } from '../importCases';

export default function CaseImport({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const { busy, error, run } = useAsync();
  const [fileName, setFileName] = useState('');
  const [plan, setPlan] = useState<CaseImportPlan | null>(null);
  const [readError, setReadError] = useState('');
  const [done, setDone] = useState('');

  function model() {
    const client = db.clients[0];
    const lawyer = db.members.find((m) => m.role === 'advogado' || m.role === 'administrador');
    void exportExcel('modelo-processos.xls', 'Modelo de importação de processos', [{
      heading: 'Processos',
      rows: [
        [...CASE_IMPORT_HEADERS],
        ['EXEMPLO/2026', 'Tribunal Judicial da Cidade de Maputo', client?.name ?? '', client?.nuit ?? '', lawyer?.name ?? '', 'Cível', 'Aberto', '0', todayISO(), '', '', '', 'Apague esta linha. Ela não é importada.'],
      ],
    }]);
  }

  async function onFile(file?: File) {
    setDone(''); setReadError(''); setPlan(null);
    if (!file) return;
    setFileName(file.name);
    try {
      const table = await readCaseFile(file);
      setPlan(planCaseImport(table, db));
    } catch {
      setReadError('Não foi possível ler este ficheiro. Use o modelo Excel ou um CSV com o mesmo cabeçalho.');
    }
  }

  function confirm() {
    if (!plan || plan.ready.length === 0) return;
    void run(async () => {
      let created = 0;
      let updated = 0;
      for (const item of plan.ready) {
        const saved = await store.save('cases', item.row);
        if (item.action === 'criar') {
          created++;
          await store.save('caseEvents', {
            caseId: saved.id, date: todayISO(), title: 'Processo importado',
            description: `Importado de ${fileName || 'ficheiro'}.`, authorId: store.getState().session?.id,
          });
        } else updated++;
      }
      setDone(`${created} criado${created === 1 ? '' : 's'} · ${updated} atualizado${updated === 1 ? '' : 's'}.`);
      setPlan(null);
    });
  }

  return (
    <Modal title="Importar processos" onClose={onClose} wide>
      <p className="muted">Cada linha precisa do número, do tribunal, do cliente já existente (nome ou NUIT) e do advogado responsável. Um número que já exista é atualizado, sem duplicar o processo.</p>
      <div className="row gap wrap" style={{ margin: '12px 0' }}>
        <button type="button" className="btn ghost" onClick={model}>Descarregar modelo</button>
        <label className="btn">Escolher ficheiro<input type="file" accept=".csv,.txt,.xls,.xlsx,text/csv" hidden onChange={(e) => void onFile(e.target.files?.[0])} /></label>
      </div>
      {fileName && <p><strong>{fileName}</strong></p>}
      {readError && <div className="alert">{readError}</div>}
      {plan && (
        <>
          <p>{plan.ready.length} pronto{plan.ready.length === 1 ? '' : 's'} para importar · {plan.issues.length} com erro.</p>
          {plan.ready.length > 0 && <div className="list-item"><div>{plan.ready.slice(0, 8).map((item) => <div key={item.line}>Linha {item.line}: {item.action === 'criar' ? 'criar' : 'atualizar'} {item.label}</div>)}{plan.ready.length > 8 && <div className="muted">e mais {plan.ready.length - 8}</div>}</div></div>}
          {plan.issues.map((issue) => <div className="alert" key={`${issue.line}-${issue.message}`}>Linha {issue.line}: {issue.message}</div>)}
        </>
      )}
      {done && <div className="live" style={{ marginTop: 10 }}>{done} A lista de processos já reflete a importação.</div>}
      {error && <div className="alert">{error}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onClose}>Fechar</button>
        <button type="button" className="btn" disabled={busy || !plan || plan.ready.length === 0} onClick={confirm}>{busy ? 'A importar…' : 'Importar'}</button>
      </div>
    </Modal>
  );
}
