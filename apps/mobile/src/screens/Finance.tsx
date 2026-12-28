import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { clientDebts, dashboardMetrics, daysUntil, formatDate, formatMZN, invoiceStatus, periodRange, useDb, usePermission, useStore } from '@adv/shared';
import { Badge, Btn, Card, Row, Screen, Segmented, Stat, s, tone, useAsync } from '../ui';
import { View } from 'react-native';
import { C } from '../theme';

export default function Finance() {
  const db = useDb(); const store = useStore(); const can = usePermission();
  const [tab, setTab] = useState<'Faturas' | 'Movimentos'>('Faturas');
  const m = useMemo(() => dashboardMetrics(db, periodRange('ano')), [db]);
  const { error, run } = useAsync();
  const client = (id?: string) => db.clients.find((c) => c.id === id)?.name ?? '—';
  return (
    <Screen title="Financeiro" subtitle="Este ano · valores em MZN">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <Stat label="Receita total" value={formatMZN(m.revenue)} color={C.green} /><Stat label="Despesas totais" value={formatMZN(m.expenses)} color={C.gold} />
        <Stat label="Saldo líquido" value={formatMZN(m.net)} color={m.net >= 0 ? C.green : C.red} /><Stat label="A receber" value={formatMZN(m.pending)} hint={m.overdueInvoices ? `${m.overdueInvoices} vencida(s)` : undefined} />
      </View>
      <Card title="Planilha de clientes sem pagar">
        {clientDebts(db).length === 0 ? <Text style={s.muted}>Nenhum cliente em dívida.</Text> : clientDebts(db).map((d) => {
          const oldest = d.invoices[0];
          const late = Math.max(0, -daysUntil(d.oldestDue));
          const openDays = oldest ? Math.max(0, -daysUntil(oldest.issueDate)) : 0;
          return (
            <View key={d.client.id} style={s.item}>
              <Text style={{ fontWeight: '700', color: C.text }}>{d.client.name}</Text>
              <Text style={s.muted}>{d.invoices.map((i) => `${i.number} · ${formatMZN(i.amount)} · vence ${formatDate(i.dueDate)}`).join(' · ')}</Text>
              <Text style={s.muted}>{formatMZN(d.total)} · {openDays} dia(s) sem pagar · devia pagar até {formatDate(d.oldestDue)}{late ? ` · ${late} dia(s) após o vencimento` : ''}</Text>
              <Text style={s.muted}>{d.lawyers}{d.overdue ? ` · vencido ${formatMZN(d.overdue)}` : ''}</Text>
            </View>
          );
        })}
      </Card>
      <Segmented options={['Faturas', 'Movimentos'] as const} value={tab} onChange={setTab} />
      {error ? <Text style={s.err}>{error}</Text> : null}
      {tab === 'Faturas' ? db.invoices.slice().sort((a, b) => b.issueDate.localeCompare(a.issueDate)).map((i) => { const st = invoiceStatus(i); return (
        <Card key={i.id}><Row between><Text style={{ fontWeight: '700', color: C.text }}>{i.number}</Text><Badge tone={tone.invoice(st)}>{st}</Badge></Row>
          <Text style={{ color: C.text }}>{client(i.clientId)}</Text><Text style={s.muted}>{formatMZN(i.amount)} · vence {formatDate(i.dueDate)}</Text>
          {st !== 'Pago' && can('finance', 'update') && <View style={{ marginTop: 8 }}><Btn title="Marcar como paga" onPress={() => void run(() => store.markInvoicePaid(i))} /></View>}</Card>); })
        : db.transactions.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40).map((t) => (
          <Card key={t.id}><Row between><Text style={{ color: C.text, flexShrink: 1 }}>{t.description}</Text>
            <Text style={{ fontWeight: '700', color: t.type === 'receita' ? C.green : C.red }}>{t.type === 'receita' ? '+' : '-'}{formatMZN(t.amount)}</Text></Row>
            <Text style={s.muted}>{formatDate(t.date)} · {t.category}</Text></Card>))}
    </Screen>
  );
}
