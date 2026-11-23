import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CASE_STATUSES, formatDate, formatMZN, normalize, todayISO, useDb, usePermission, useStore, type Case } from '@adv/shared';
import { Badge, Btn, Card, Empty, Input, Row, Screen, Segmented, Sheet, s, tone, useAsync } from '../ui';
import { C } from '../theme';

export default function Cases() {
  const db = useDb();
  const [q, setQ] = useState(''); const [f, setF] = useState<'Todos' | Case['status']>('Todos'); const [id, setId] = useState<string | null>(null);
  const client = (cid: string) => db.clients.find((c) => c.id === cid)?.name ?? '—';
  const list = useMemo(() => { const n = normalize(q); return db.cases.filter((c) => (f === 'Todos' || c.status === f) && (!n || [c.number, c.court, client(c.clientId)].some((v) => normalize(v).includes(n)))); }, [db.cases, db.clients, q, f]);
  const open = db.cases.find((c) => c.id === id);
  return (
    <Screen title="Casos" subtitle={`${db.cases.filter((c) => c.status !== 'Encerrado').length} ativos`}>
      <Input placeholder="Pesquisar processo, tribunal ou cliente…" value={q} onChangeText={setQ} />
      <Segmented options={['Todos', ...CASE_STATUSES] as const} value={f} onChange={setF} />
      {list.length === 0 ? <Empty text="Nenhum caso." /> : list.map((c) => (
        <Pressable key={c.id} onPress={() => setId(c.id)}>
          <Card><Row between><Text style={{ fontWeight: '700', color: C.text }}>{c.number}</Text><Badge tone={tone.caseS(c.status)}>{c.status}</Badge></Row>
            <Text style={{ color: C.text }}>{client(c.clientId)}</Text><Text style={s.muted}>{c.area} · {formatMZN(c.value)}</Text></Card>
        </Pressable>))}
      {open && <CaseSheet c={open} onClose={() => setId(null)} />}
    </Screen>
  );
}

function CaseSheet({ c, onClose }: { c: Case; onClose: () => void }) {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [t, setT] = useState(''); const { busy, error, run } = useAsync();
  const events = db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return (
    <Sheet title={`Processo ${c.number}`} onClose={onClose}>
      <Row><Badge tone={tone.caseS(c.status)}>{c.status}</Badge><Badge tone="purple">{c.area}</Badge></Row>
      <Text style={{ fontWeight: '700', marginTop: 8, color: C.text }}>{db.clients.find((x) => x.id === c.clientId)?.name}</Text>
      <Text style={s.muted}>{c.court}{c.judge ? ` · ${c.judge}` : ''}</Text>
      <Text style={{ marginVertical: 8, color: C.text }}>Valor da causa: {formatMZN(c.value)} · Aberto em {formatDate(c.openedAt)}</Text>
      {c.description ? <Text style={{ color: C.text }}>{c.description}</Text> : null}
      {can('cases', 'update') && (<><Text style={[s.h3, { marginTop: 14 }]}>Alterar estado</Text>
        <Segmented options={CASE_STATUSES} value={c.status} onChange={(v) => void run(() => store.save('cases', { id: c.id, status: v }))} /></>)}
      {can('cases', 'create') && (<><Input placeholder="Novo andamento…" value={t} onChangeText={setT} />
        <Btn title="Adicionar andamento" disabled={busy || !t.trim()} onPress={() => void run(async () => { await store.save('caseEvents', { caseId: c.id, date: todayISO(), title: t, authorId: store.getState().session?.id }); setT(''); })} /></>)}
      {error ? <Text style={s.err}>{error}</Text> : null}
      <Text style={[s.h3, { marginTop: 16 }]}>Linha do tempo</Text>
      {events.length === 0 ? <Text style={s.muted}>Sem andamentos.</Text> : events.map((e) => (
        <View key={e.id} style={s.item}><Text style={{ fontWeight: '600', color: C.text }}>{e.title}</Text><Text style={s.muted}>{formatDate(e.date)}</Text>{e.description ? <Text style={{ color: C.text }}>{e.description}</Text> : null}</View>))}
    </Sheet>
  );
}
