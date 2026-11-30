import { useState } from 'react';
import { Text, View } from 'react-native';
import { PRIORITIES, TASK_STATUSES, daysUntil, formatDate, formatDateTime, useDb, usePermission, useStore, type Priority, type TaskStatus } from '@adv/shared';
import { Badge, Btn, Card, Empty, Input, Row, Screen, Segmented, Sheet, s, tone, useAsync } from '../ui';
import { C } from '../theme';

export default function Tasks() {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [col, setCol] = useState<TaskStatus>('Novo'); const [adding, setAdding] = useState(false);
  const { error, run } = useAsync();
  const items = db.tasks.filter((t) => t.status === col).sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
  return (
    <Screen title="Tarefas" subtitle="Quadro Kanban" right={can('tasks', 'create') ? <Btn title="+ Nova" onPress={() => setAdding(true)} /> : undefined}>
      <Segmented options={TASK_STATUSES} value={col} onChange={setCol} />
      <Text style={[s.muted, { marginBottom: 8 }]}>{TASK_STATUSES.map((x) => `${x}: ${db.tasks.filter((t) => t.status === x).length}`).join(' · ')}</Text>
      {error ? <Text style={s.err}>{error}</Text> : null}
      {items.length === 0 ? <Empty text="Sem tarefas nesta coluna." /> : items.map((t) => {
        const i = TASK_STATUSES.indexOf(t.status);
        return (
          <Card key={t.id}>
            <Text style={{ fontWeight: '700', color: C.text }}>{t.title}</Text>
            <Row><Badge tone={tone.priority(t.priority)}>{t.priority}</Badge>
              {t.dueDate ? <Badge tone={t.status !== 'Concluído' && daysUntil(t.dueDate) < 0 ? 'red' : 'neutral'}>{formatDate(t.dueDate)}</Badge> : null}
              <Text style={s.muted}>{db.members.find((m) => m.id === t.assigneeId)?.name}</Text></Row>
            {db.activity.filter((a) => a.entity === 'tasks' && a.entityId === t.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1).map((a) => (
              <Text key={a.id} style={s.muted}>{a.from ? `${a.from} → ${a.to}` : a.to} · {db.members.find((m) => m.id === a.authorId)?.name ?? 'Utilizador'} · {formatDateTime(a.at)}</Text>
            ))}
            {can('tasks', 'update') && <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {i > 0 && <Btn kind="ghost" title={`← ${TASK_STATUSES[i - 1]}`} onPress={() => void run(() => store.moveTask(t.id, TASK_STATUSES[i - 1]))} />}
              {i < 2 && <Btn kind="ghost" title={`${TASK_STATUSES[i + 1]} →`} onPress={() => void run(() => store.moveTask(t.id, TASK_STATUSES[i + 1]))} />}
            </View>}
          </Card>);
      })}
      {adding && <NewTask onClose={() => setAdding(false)} />}
    </Screen>
  );
}

function NewTask({ onClose }: { onClose: () => void }) {
  const store = useStore(); const db = useDb();
  const [title, setTitle] = useState(''); const [prio, setPrio] = useState<Priority>('Média'); const [due, setDue] = useState('');
  const [who, setWho] = useState(store.getState().session?.id ?? '');
  const { busy, error, run } = useAsync();
  return (
    <Sheet title="Nova tarefa" onClose={onClose}>
      <Input label="Título" value={title} onChangeText={setTitle} />
      <Text style={s.label}>Prioridade</Text><Segmented options={PRIORITIES} value={prio} onChange={setPrio} />
      <Input label="Prazo (AAAA-MM-DD)" value={due} onChangeText={setDue} placeholder="2026-12-31" />
      <Text style={s.label}>Responsável</Text>
      <Segmented options={db.members.map((m) => m.name)} value={db.members.find((m) => m.id === who)?.name ?? ''} onChange={(n) => setWho(db.members.find((m) => m.name === n)!.id)} />
      {error ? <Text style={s.err}>{error}</Text> : null}
      <Btn title={busy ? 'A guardar…' : 'Guardar'} disabled={busy || !title.trim()} onPress={() => void run(async () => {
        if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error('Prazo inválido (AAAA-MM-DD).');
        await store.save('tasks', { title, priority: prio, dueDate: due || undefined, assigneeId: who || undefined, status: 'Novo' }); onClose();
      })} />
    </Sheet>
  );
}
