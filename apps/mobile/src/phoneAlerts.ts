import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { AlertPlan } from '@adv/shared';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const HEARD = 'adv.phone.heard';

/** Agenda o toque no sistema do telemóvel. Continua a tocar depois de sair da aplicação. */
export async function syncPhoneAlerts(plan: AlertPlan[]) {
  const current = await Notifications.getPermissionsAsync();
  const perm = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!perm.granted) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('prazos', {
      name: 'Prazos, custos e dívidas',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 280, 160, 280],
    });
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  const today = new Date().toISOString().slice(0, 10);
  let heard: string[] = [];
  try { heard = JSON.parse((await AsyncStorage.getItem(HEARD)) || '[]'); } catch { heard = []; }
  heard = heard.filter((id) => id.endsWith(today));
  for (const item of plan.slice(0, 60)) {
    const when = new Date(item.when);
    const past = !Number.isFinite(when.getTime()) || when.getTime() <= Date.now() + 4000;
    if (past && heard.includes(item.id + today)) continue;
    const date = past ? new Date(Date.now() + 8000) : when;
    await Notifications.scheduleNotificationAsync({
      content: { title: item.title, body: item.body, sound: true },
      trigger: { date, channelId: 'prazos' },
    });
    if (past) heard.push(item.id + today);
  }
  await AsyncStorage.setItem(HEARD, JSON.stringify(heard));
}
