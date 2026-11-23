import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { PERIOD_LABEL, URGENCY_LABEL, dashboardMetrics, formatCompactMZN, formatDate, formatMZN, formatTime, periodRange, useDb, usePermission, type PeriodPreset } from '@adv/shared';
import { Badge, Bars, Card, Empty, Row, Screen, Segmented, Stat, s, tone } from '../ui';
import { C } from '../theme';

const PERIODS: PeriodPreset[] = ['mes', '30d', 'trimestre', 'ano'];

export default function Dashboard() {
  const db = useDb(); const can = usePermission();
  const [p, setP] = useState<PeriodPreset>('mes');
  const m = useMemo(() => dashboardMetrics(db, periodRange(p)), [db, p]);
  const fin = can('finance');
  return (
    <Screen title="Painel" subtitle="Em tempo real" brand>
      {fin && <Segmented options={PERIODS.map((x) => PERIOD_LABEL[x])} value={PERIOD_LABEL[p]} onChange={(l) => setP(PERIODS.find((x) => PERIOD_LABEL[x] === l)!)} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <Stat label="Casos ativos" value={m.activeCases} />
        <Stat label="Clientes ativos" value={m.activeClients} />
        {fin && <Stat label="Receita no período" value={formatMZN(m.revenue)} color={C.green} />}
        {fin && <Stat label="Saldo líquido" value={formatMZN(m.net)} color={m.net >= 0 ? C.green : C.red} />}
      </View>
      <Card title="Prazos urgentes">
        {m.urgent.length === 0 ? <Empty text="Sem prazos nos próximos 7 dias ✔" /> : m.urgent.map((e) => (
          <View key={e.id} style={s.item}>
            <Text style={{ fontWeight: '600', color: C.text }}>{e.title}</Text>
            <Text style={s.muted}>{formatDate(e.startAt)} às {formatTime(e.startAt)}</Text>
            <Row><Badge tone="purple">{e.type}</Badge><Badge tone={tone.urgency(e.urgency)}>{e.days < 0 ? `${Math.abs(e.days)} d em atraso` : e.days === 0 ? 'Hoje' : `${URGENCY_LABEL[e.urgency]} · ${e.days} d`}</Badge></Row>
          </View>))}
      </Card>
      {fin && <Card title="Receitas vs. Despesas">
        {m.monthly.map((x) => (
          <View key={x.key} style={{ marginBottom: 8 }}>
            <Text style={s.muted}>{x.label}</Text>
            <Bars data={[{ label: 'Receitas', value: x.receitas, color: C.green }, { label: 'Despesas', value: x.despesas, color: C.gold }]} format={formatCompactMZN} />
          </View>))}
      </Card>}
      <Card title="Casos por área"><Bars data={m.byArea.map((a) => ({ label: a.name, value: a.value }))} /></Card>
    </Screen>
  );
}
