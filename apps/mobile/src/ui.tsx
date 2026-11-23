import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import logo from '../assets/logo.png';
import { C, TONES } from './theme';

export const Screen = ({ title, subtitle, right, brand, children }: { title: string; subtitle?: string; right?: ReactNode; brand?: boolean; children: ReactNode }) => (
  <SafeAreaView style={s.safe}>
    {brand ? (
      <View style={{ alignItems: 'center', backgroundColor: '#fff', paddingTop: 8, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Image source={logo} style={{ width: 168, height: 108 }} resizeMode="contain" accessibilityLabel="Moreira Rêgo Advogado" />
      </View>
    ) : null}
    <View style={s.head}><View style={{ flex: 1 }}><Text style={s.h1}>{title}</Text>{subtitle ? <Text style={s.muted}>{subtitle}</Text> : null}</View>{right}</View>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  </SafeAreaView>
);
export const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
  <View style={s.card}>{title ? <Text style={s.h3}>{title}</Text> : null}{children}</View>
);
export const Stat = ({ label, value, hint, color }: { label: string; value: string | number; hint?: string; color?: string }) => (
  <View style={[s.stat, { borderLeftColor: color ?? C.navy2 }]}><Text style={s.muted}>{label}</Text><Text style={s.statV}>{value}</Text>{hint ? <Text style={s.hint}>{hint}</Text> : null}</View>
);
export const Badge = ({ tone = 'neutral', children }: { tone?: string; children: ReactNode }) => {
  const t = TONES[tone] ?? TONES.neutral;
  return <View style={[s.badge, { backgroundColor: t.bg }]}><Text style={{ color: t.fg, fontSize: 11, fontWeight: '700' }}>{children}</Text></View>;
};
export const Btn = ({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean }) => (
  <Pressable onPress={onPress} disabled={disabled} style={[s.btn, kind === 'ghost' && s.btnGhost, kind === 'danger' && { backgroundColor: C.red, borderColor: C.red }, disabled && { opacity: 0.5 }]}>
    <Text style={{ color: kind === 'ghost' ? C.text : '#fff', fontWeight: '600' }}>{title}</Text>
  </Pressable>
);
export const Input = (p: TextInputProps & { label?: string; error?: string }) => (
  <View style={{ marginBottom: 10 }}>{p.label ? <Text style={s.label}>{p.label}</Text> : null}
    <TextInput placeholderTextColor="#9aa5b5" {...p} style={[s.input, p.style]} />{p.error ? <Text style={s.err}>{p.error}</Text> : null}</View>
);
export const Row = ({ children, between }: { children: ReactNode; between?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: between ? 'space-between' : 'flex-start', gap: 8, flexWrap: 'wrap' }}>{children}</View>
);
export const Empty = ({ text }: { text: string }) => <Text style={[s.muted, { textAlign: 'center', padding: 20 }]}>{text}</Text>;
export const Sheet = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SafeAreaView style={s.safe}>
      <View style={s.head}><Text style={[s.h1, { flex: 1 }]}>{title}</Text><Btn title="Fechar" kind="ghost" onPress={onClose} /></View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </SafeAreaView>
  </Modal>
);
export function Segmented<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(o)} style={[s.seg, value === o && s.segOn]}><Text style={{ color: value === o ? '#fff' : C.text, fontWeight: '600' }}>{o}</Text></Pressable>
      ))}
    </ScrollView>
  );
}
/** Barras horizontais simples (sem dependências de gráficos). */
export function Bars({ data, format }: { data: { label: string; value: number; color?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return <View>{data.map((d) => (
    <View key={d.label} style={{ marginBottom: 8 }}>
      <Row between><Text style={{ color: C.text }}>{d.label}</Text><Text style={s.muted}>{format ? format(d.value) : d.value}</Text></Row>
      <View style={s.track}><View style={{ width: `${(d.value / max) * 100}%`, height: 8, borderRadius: 99, backgroundColor: d.color ?? C.navy2 }} /></View>
    </View>))}</View>;
}
export const Loading = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg, gap: 18 }}>
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 10 }}>
      <Image source={logo} style={{ width: 210, height: 135 }} resizeMode="contain" accessibilityLabel="Moreira Rêgo Advogado" />
    </View>
    <ActivityIndicator size="large" color={C.gold} />
  </View>
);
export function useAsync() {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function run(fn: () => Promise<unknown>) { setBusy(true); setError(''); try { await fn(); return true; } catch (e: any) { setError(e?.message ?? 'Erro'); return false; } finally { setBusy(false); } }
  return { busy, error, run, setError };
}
export const tone = {
  priority: (p: string) => (p === 'Urgente' ? 'red' : p === 'Alta' ? 'amber' : p === 'Média' ? 'blue' : 'neutral'),
  caseS: (x: string) => (x === 'Encerrado' ? 'neutral' : x === 'Suspenso' ? 'amber' : x === 'Em Andamento' ? 'blue' : 'green'),
  invoice: (x: string) => (x === 'Pago' ? 'green' : x === 'Vencido' ? 'red' : 'amber'),
  urgency: (u: string) => (u === 'vencido' ? 'red' : u === 'hoje' || u === 'urgente' ? 'amber' : u === 'proximo' ? 'blue' : 'neutral'),
};
export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 4, gap: 8 },
  h1: { fontSize: 22, fontWeight: '800', color: C.text }, h3: { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 8 },
  muted: { color: C.muted, fontSize: 12 }, hint: { color: C.muted, fontSize: 11, marginTop: 2 },
  card: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 12 },
  stat: { flex: 1, minWidth: '46%', backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, borderLeftWidth: 4, padding: 12 },
  statV: { fontSize: 18, fontWeight: '800', color: C.text, marginTop: 4 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99 },
  btn: { backgroundColor: C.navy, borderColor: C.navy, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  btnGhost: { backgroundColor: 'transparent', borderColor: C.line },
  label: { fontSize: 12, color: C.muted, fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#fff', color: C.text, fontSize: 14 },
  err: { color: C.red, fontSize: 12, marginTop: 3 },
  seg: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, marginRight: 6 },
  segOn: { backgroundColor: C.navy2, borderColor: C.navy2 },
  track: { height: 8, borderRadius: 99, backgroundColor: '#e3e8f0', marginTop: 4 },
  item: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#eef1f6' },
});
