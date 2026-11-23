import { useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { formatNUIT, isValidNUIT, isValidPhoneMZ, normalize, onlyDigits, useDb, usePermission, useStore, type Client } from '@adv/shared';
import { Badge, Btn, Card, Empty, Input, Row, Screen, Segmented, Sheet, s, useAsync } from '../ui';
import { C } from '../theme';

export default function Clients() {
  const db = useDb(); const can = usePermission();
  const [q, setQ] = useState(''); const [adding, setAdding] = useState(false); const [id, setId] = useState<string | null>(null);
  const list = useMemo(() => { const n = normalize(q); return db.clients.filter((c) => !n || [c.name, c.nuit, c.phone, c.email].some((v) => normalize(v).includes(n))).sort((a, b) => a.name.localeCompare(b.name)); }, [db.clients, q]);
  const open = db.clients.find((c) => c.id === id);
  return (
    <Screen title="Clientes" subtitle={`${db.clients.length} em carteira`} right={can('clients', 'create') ? <Btn title="+ Novo" onPress={() => setAdding(true)} /> : undefined}>
      <Input placeholder="Pesquisar nome, NUIT, telefone…" value={q} onChangeText={setQ} />
      {list.length === 0 ? <Empty text="Nenhum cliente." /> : list.map((c) => (
        <Pressable key={c.id} onPress={() => setId(c.id)}><Card>
          <Row between><Text style={{ fontWeight: '700', color: C.text, flexShrink: 1 }}>{c.name}</Text><Badge tone={c.status === 'Ativo' ? 'green' : 'neutral'}>{c.status}</Badge></Row>
          <Text style={s.muted}>{c.type === 'singular' ? 'Singular' : 'Coletiva'} · NUIT {formatNUIT(c.nuit)}</Text><Text style={s.muted}>{c.phone} {c.email ? `· ${c.email}` : ''}</Text></Card></Pressable>))}
      {open && <Detail c={open} onClose={() => setId(null)} />}
      {adding && <Form onClose={() => setAdding(false)} />}
    </Screen>
  );
}

function Detail({ c, onClose }: { c: Client; onClose: () => void }) {
  const db = useDb();
  return (
    <Sheet title={c.name} onClose={onClose}>
      <Text style={{ color: C.text }}>NUIT {formatNUIT(c.nuit)} · {c.type === 'singular' ? 'Pessoa singular' : 'Pessoa coletiva'}</Text>
      <Text style={s.muted}>{c.phone} · {c.email}</Text><Text style={s.muted}>{[c.neighborhood, c.city, c.province].filter(Boolean).join(', ')}</Text>
      {c.notes ? <Text style={{ marginVertical: 8, color: C.text }}>{c.notes}</Text> : null}
      <Text style={[s.h3, { marginTop: 14 }]}>Processos</Text>
      {db.cases.filter((x) => x.clientId === c.id).map((x) => <Text key={x.id} style={s.item}>{x.number} — {x.area} ({x.status})</Text>)}
      <Text style={[s.h3, { marginTop: 14 }]}>Documentos</Text>
      {db.documents.filter((x) => x.clientId === c.id).map((x) => <Text key={x.id} style={s.item}>{x.name}</Text>)}
    </Sheet>
  );
}

function Form({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [type, setType] = useState<'singular' | 'coletiva'>('singular');
  const [name, setName] = useState(''); const [nuit, setNuit] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({}); const { busy, error, run } = useAsync();
  function submit() {
    const x: Record<string, string> = {};
    if (!name.trim()) x.name = 'Obrigatório'; if (!isValidNUIT(nuit)) x.nuit = 'NUIT deve ter 9 dígitos'; if (phone && !isValidPhoneMZ(phone)) x.phone = 'Formato +258 8X XXX XXXX';
    setErrs(x); if (Object.keys(x).length) return;
    void run(async () => { await store.save('clients', { type, name, nuit: onlyDigits(nuit), phone, email, status: 'Ativo' }); onClose(); });
  }
  return (
    <Sheet title="Novo cliente" onClose={onClose}>
      <Segmented options={['singular', 'coletiva'] as const} value={type} onChange={setType} />
      <Input label={type === 'coletiva' ? 'Razão social' : 'Nome completo'} value={name} onChangeText={setName} error={errs.name} />
      <Input label="NUIT (9 dígitos)" value={nuit} onChangeText={setNuit} keyboardType="number-pad" error={errs.nuit} />
      <Input label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errs.phone} />
      <Input label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      {error ? <Text style={s.err}>{error}</Text> : null}
      <Btn title={busy ? 'A guardar…' : 'Guardar'} disabled={busy} onPress={submit} />
    </Sheet>
  );
}
