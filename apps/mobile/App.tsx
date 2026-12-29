import { useEffect, useRef } from 'react';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, activityNotice, alertPlan, useAppState, useDb, usePermission, useSession, useStore } from '@adv/shared';
import * as Notifications from 'expo-notifications';
import { syncPhoneAlerts } from './src/phoneAlerts';
import { store } from './src/provider';
import { Loading } from './src/ui';
import { C } from './src/theme';
import Login from './src/screens/Login';
import Dashboard from './src/screens/Dashboard';
import Cases from './src/screens/Cases';
import Clients from './src/screens/Clients';
import Tasks from './src/screens/Tasks';
import Finance from './src/screens/Finance';
import More from './src/screens/More';

const Tab = createBottomTabNavigator();
const icon = (g: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 18 }}>{g}</Text>;

function Root() {
  const st = useStore();
  const db = useDb();
  const { status } = useAppState();
  const can = usePermission();
  const me = useSession();
  const known = useRef<Set<string> | null>(null);
  useEffect(() => { void st.init(); }, [st]);
  useEffect(() => {
    if (status !== 'ready' || st.provider.mode !== 'cloud') return;
    const pull = () => { void st.refresh().catch(() => undefined); };
    const timer = setInterval(pull, 15000);
    return () => clearInterval(timer);
  }, [status, st]);
  useEffect(() => {
    if (status !== 'ready') return;
    void syncPhoneAlerts(alertPlan(db, me?.alertDays?.length ? me.alertDays : [5])).catch(() => undefined);
  }, [status, db, me?.alertDays]);
  useEffect(() => {
    if (status !== 'ready') return;
    const ids = db.activity.map((a) => a.id);
    if (!known.current) { known.current = new Set(ids); return; }
    const fresh = db.activity.filter((a) => !known.current!.has(a.id) && a.authorId && a.authorId !== me?.id);
    known.current = new Set([...known.current, ...ids]);
    for (const row of fresh.slice(0, 4)) {
      const note = activityNotice(db, row);
      void Notifications.scheduleNotificationAsync({
        content: { title: note.title, body: note.body, sound: true },
        trigger: null,
      }).catch(() => undefined);
    }
  }, [status, db, me?.id]);
  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Login />;
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: C.navy2, tabBarInactiveTintColor: C.muted, tabBarLabelStyle: { fontSize: 11 } }}>
        {can('dashboard') && <Tab.Screen name="Painel" component={Dashboard} options={{ tabBarIcon: icon('▦') }} />}
        {can('cases') && <Tab.Screen name="Casos" component={Cases} options={{ tabBarIcon: icon('⚖') }} />}
        {can('clients') && <Tab.Screen name="Clientes" component={Clients} options={{ tabBarIcon: icon('☺') }} />}
        {can('tasks') && <Tab.Screen name="Tarefas" component={Tasks} options={{ tabBarIcon: icon('✓') }} />}
        {can('finance') && <Tab.Screen name="Financeiro" component={Finance} options={{ tabBarIcon: icon('MT') }} />}
        <Tab.Screen name="Mais" component={More} options={{ tabBarIcon: icon('≡') }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider store={store}><StatusBar style="dark" /><Root /></StoreProvider>
    </SafeAreaProvider>
  );
}
