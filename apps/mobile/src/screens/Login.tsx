import { useState } from 'react';
import { Image, Pressable, SafeAreaView, Text, View } from 'react-native';
import logo from '../../assets/logo.png';
import { DEMO_PASSWORD, useStore } from '@adv/shared';
import { provider } from '../provider';
import { Btn, Input, s, useAsync } from '../ui';
import { C } from '../theme';

const DEMOS: [string, string][] = [['Administrador', 'admin@demo.co.mz'], ['Advogado', 'advogado@demo.co.mz'], ['Estagiário', 'estagiario@demo.co.mz'], ['Administrativo', 'administrativo@demo.co.mz']];

export default function Login() {
  const store = useStore();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const { busy, error, run } = useAsync();
  return (
    <SafeAreaView style={[s.safe, { justifyContent: 'center', padding: 20 }]}>
      <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: C.line }}>
        <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 8, alignSelf: 'center', marginBottom: 8 }}>
          <Image source={logo} style={{ width: 220, height: 140 }} resizeMode="contain" accessibilityLabel="Moreira Rêgo Advogado" />
        </View>
        <Text style={[s.muted, { marginBottom: 16, textAlign: 'center' }]}>Sistema de gestão do escritório</Text>
        <Input label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Input label="Palavra-passe" value={pw} onChangeText={setPw} secureTextEntry />
        {error ? <Text style={s.err}>{error}</Text> : null}
        <Btn title={busy ? 'A entrar…' : 'Entrar'} disabled={busy} onPress={() => void run(() => store.signIn(email, pw))} />
        {provider.mode === 'demo' && (
          <View style={{ marginTop: 14 }}>
            <Text style={s.muted}>Modo demo · palavra-passe {DEMO_PASSWORD}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {DEMOS.map(([l, e]) => <Pressable key={e} onPress={() => { setEmail(e); setPw(DEMO_PASSWORD); }} style={[s.seg, { marginRight: 0 }]}><Text style={{ color: C.text, fontWeight: '600' }}>{l}</Text></Pressable>)}
            </View>
          </View>)}
      </View>
    </SafeAreaView>
  );
}
