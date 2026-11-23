import { useMemo, useState, type FormEvent } from 'react';
import { PRIORITIES, TASK_STATUSES, daysUntil, formatDate, useDb, usePermission, useStore, type Task, type TaskStatus } from '@adv/shared';
import { Badge, Field, Input, Modal, PageHeader, priorityTone, useAsync, useDraft } from '../components/ui';

export default function Tasks() {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [mine, setMine] = useState(false);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const [err, setErr] = useState('');
  const me = store.getState().session?.id;
  const member = (id?: string) => db.members.find((m) => m.id === id)?.name;
  const list = useMemo(() => db.tasks.filter((t) => !mine || t.assigneeId === me), [db.tasks, mine, me]);
  const canMove = can('tasks', 'update');

  async function move(id: string, status: TaskStatus) {
    setErr('');
    try { await store.moveTask(id, status); } catch (e: any) { setErr(e.message); }
  }

  return (
    <>
      <PageHeader title="Tarefas" subtitle="Quadro Kanban da equipa"
        actions={<>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Só as minhas</label>
          {can('tasks', 'create') && <button className="btn" onClick={() => setEdit({ status: 'Novo', priority: 'Média', assigneeId: me })}>+ Nova tarefa</button>}
        </>} />
      {err && <div className="alert" style={{ marginBottom: 10 }}>{err}</div>}
      <div className="kanban">
        {TASK_STATUSES.map((st) => {
          const items = list.filter((t) => t.status === st).sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
          return (
            <div key={st} className={'col' + (over === st ? ' over' : '')}
              onDragOver={(e) => { if (canMove) { e.preventDefault(); setOver(st); } }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); const t = db.tasks.find((x) => x.id === id); if (t && t.status !== st) void move(id, st); }}>
              <h3><span>{st}</span><Badge>{items.length}</Badge></h3>
              {items.map((t) => {
                const late = t.dueDate && t.status !== 'Concluído' && daysUntil(t.dueDate) < 0;
                const idx = TASK_STATUSES.indexOf(t.status);
                return (
                  <div key={t.id} className="task" draggable={canMove} onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}>
                    <h4 onClick={() => setEdit(t)} style={{ cursor: 'pointer' }}>{t.title}</h4>
                    <div className="meta">
                      <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
                      {t.dueDate && <Badge tone={late ? 'red' : 'neutral'}>{formatDate(t.dueDate)}</Badge>}
                      {member(t.assigneeId) && <span>{member(t.assigneeId)}</span>}
                    </div>
                    {(t.caseId || t.clientId) && <div className="meta" style={{ marginTop: 6 }}>{t.caseId ? 'Processo ' + db.cases.find((c) => c.id === t.caseId)?.number : db.clients.find((c) => c.id === t.clientId)?.name}</div>}
                    {canMove && (
                      <div className="row gap" style={{ marginTop: 8 }}>
                        {idx > 0 && <button className="btn ghost small" onClick={() => move(t.id, TASK_STATUSES[idx - 1])}>← {TASK_STATUSES[idx - 1]}</button>}
                        {idx < 2 && <button className="btn ghost small" onClick={() => move(t.id, TASK_STATUSES[idx + 1])}>{TASK_STATUSES[idx + 1]} →</button>}
                      </div>)}
                  </div>);
              })}
            </div>);
        })}
      </div>
      {edit && <TaskForm initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function TaskForm({ initial, onClose }: { initial: Partial<Task>; onClose: () => void }) {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [d, set] = useDraft<Partial<Task>>(initial);
  const [e1, setE1] = useState('');
  const { busy, error, run } = useAsync();
  const readOnly = d.id ? !can('tasks', 'update') : false;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!d.title?.trim()) return setE1('Obrigatório');
    void run(async () => { await store.save('tasks', d); onClose(); });
  }
  return (
    <Modal title={d.id ? 'Editar tarefa' : 'Nova tarefa'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Título" error={e1} span><Input value={d.title ?? ''} onChange={(e) => set('title', e.target.value)} disabled={readOnly} /></Field>
        <Field label="Descrição" span><textarea className="input" value={d.description ?? ''} onChange={(e) => set('description', e.target.value)} disabled={readOnly} /></Field>
        <Field label="Prioridade"><select className="input" value={d.priority} onChange={(e) => set('priority', e.target.value as Task['priority'])}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Prazo"><Input type="date" value={d.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value || undefined)} /></Field>
        <Field label="Responsável"><select className="input" value={d.assigneeId ?? ''} onChange={(e) => set('assigneeId', e.target.value || undefined)}><option value="">—</option>{db.members.filter((m) => m.status === 'Ativo').map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="Estado"><select className="input" value={d.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>{TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Caso (opcional)"><select className="input" value={d.caseId ?? ''} onChange={(e) => set('caseId', e.target.value || undefined)}><option value="">—</option>{db.cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}</select></Field>
        <Field label="Cliente (opcional)"><select className="input" value={d.clientId ?? ''} onChange={(e) => set('clientId', e.target.value || undefined)}><option value="">—</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions">
          {d.id && can('tasks', 'delete') && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Eliminar esta tarefa?')) void run(async () => { await store.remove('tasks', d.id!); onClose(); }); }}>Eliminar</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={busy || readOnly}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
