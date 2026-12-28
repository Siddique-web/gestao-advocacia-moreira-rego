import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { REST_CIPHER, REST_SIGNATURE, ROLE_LABEL, caseLoad, formatBytes, formatDate, isValidPhoneMZ, useDb, usePermission, useSession, useStore } from '@adv/shared';
import { Badge, Btn, Card, Input, Row, Screen, Segmented, s, useAsync } from '../ui';
import { C } from '../theme';

export default function More() {
  const db = useDb(); const store = useStore(); const me = useSession()!; const can = usePermission();
  const [tab, setTab] = useState<'Perfil' | 'Equipa' | 'Documentos' | 'Prazos'>('Perfil');
  const [name, setName] = useState(me.name); const [phone, setPhone] = useState(me.phone ?? ''); const [pid, setPid] = useState(me.professionalId ?? '');
  const { busy, error, run } = useAsync();
  const tabs = ['Perfil', 'Equipa', ...(can('documents') ? ['Documentos'] : []), ...(can('calendar') ? ['Prazos'] : [])] as ('Perfil' | 'Equipa' | 'Documentos' | 'Prazos')[];
  return (
    <Screen title="Mais" subtitle={`${me.name} · ${ROLE_LABEL[me.role]}`} right={<Btn kind="ghost" title="Sair" onPress={() => void store.signOut()} />}>
      <Segmented options={tabs} value={tab} onChange={setTab} />
      {tab === 'Perfil' && <Card title="O meu perfil">
        <Input label="Nome" value={name} onChangeText={setName} /><Input label="E-mail" value={me.email} editable={false} />
        <Input label="Telefone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Input label="Cédula / OAM" value={pid} onChangeText={setPid} />
        {error ? <Text style={s.err}>{error}</Text> : null}
        <Btn title={busy ? 'A guardar…' : 'Guardar perfil'} disabled={busy} onPress={() => void run(async () => { if (phone && !isValidPhoneMZ(phone)) throw new Error('Telefone inválido (+258 8X XXX XXXX).'); await store.updateOwnProfile({ name, phone, professionalId: pid }); })} />
        <Text style={[s.muted, { marginTop: 8 }]}>Ligação só por HTTPS com TLS 1.3. Os dados ficam em {REST_CIPHER} com assinatura {REST_SIGNATURE}. A sessão mantém-se neste telemóvel até Sair.</Text>
      </Card>}
      {tab === 'Equipa' && caseLoad(db).map(({ member: m, activeCases, totalCases, openTasks }) => (
        <Card key={m.id}><Row between><Text style={{ fontWeight: '700', color: C.text }}>{m.name}</Text><Badge tone="blue">{ROLE_LABEL[m.role]}</Badge></Row>
          {m.professionalId ? <Text style={s.muted}>Cédula/OAM: {m.professionalId}</Text> : null}
          <Text style={{ color: C.text, marginTop: 4 }}>{activeCases} casos ativos ({totalCases} no total) · {openTasks} tarefas abertas</Text></Card>))}
      {tab === 'Documentos' && (db.documents.length === 0 ? <Text style={s.muted}>Nenhum documento da equipa.</Text> : db.documents.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((d) => (
        <Card key={d.id}><Text style={{ fontWeight: '600', color: C.text }}>{d.name}</Text><Text style={s.muted}>{d.category} · v{d.version} · {formatBytes(d.size)} · {formatDate(d.createdAt)} · {db.members.find((m) => m.id === d.uploadedBy)?.name ?? 'Equipa'}</Text>
          <View style={{ marginTop: 8 }}><Btn kind="ghost" title="Abrir / Descarregar" onPress={() => void run(async () => { await Linking.openURL(await store.getDownloadUrl(d.storagePath)); })} /></View></Card>)))}
      {tab === 'Prazos' && db.events.filter((e) => !e.done).sort((a, b) => a.startAt.localeCompare(b.startAt)).map((e) => (
        <Card key={e.id}><Text style={{ fontWeight: '600', color: C.text }}>{e.title}</Text><Text style={s.muted}>{formatDate(e.startAt)} · {e.type}</Text></Card>))}
    </Screen>
  );
}
