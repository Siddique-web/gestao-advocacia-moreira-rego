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
      name: 'Alarmes de prazos',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 500, 180, 500, 180, 800],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableVibrate: true,
    });
  }
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const keep = new Set(plan.map((item) => item.id));
  for (const item of scheduled) {
    const id = String(item.content.data?.alertId ?? '');
    if (!keep.has(id)) await Notifications.cancelScheduledNotificationAsync(item.identifier);
  }
  const today = new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
  let heard: string[] = [];
  try { heard = JSON.parse((await AsyncStorage.getItem(HEARD)) || '[]'); } catch { heard = []; }
  heard = heard.filter((id) => id.endsWith(today));
  const already = new Set(scheduled.map((item) => String(item.content.data?.alertId ?? '')));
  for (const item of plan.slice(0, 60)) {
    const when = new Date(item.when);
    const past = !Number.isFinite(when.getTime()) || when.getTime() <= Date.now() + 4000;
    const content = {
      title: item.title,
      body: item.body,
      sound: 'default' as const,
      sticky: true,
      autoDismiss: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
      data: { alertId: item.id },
    };
    if (past) {
      if (heard.includes(item.id + today)) continue;
      await Notifications.scheduleNotificationAsync({ content, trigger: null });
      heard.push(item.id + today);
      continue;
    }
    if (already.has(item.id)) continue;
    await Notifications.scheduleNotificationAsync({
      content,
      trigger: { date: when, channelId: 'prazos' },
    });
  }
  await AsyncStorage.setItem(HEARD, JSON.stringify(heard));
}
