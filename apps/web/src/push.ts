import { createClient } from '@supabase/supabase-js';
import { assertHttpsUrl, secureFetch } from '@adv/shared';

const url = assertHttpsUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const vapid = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();

function client() {
  if (!url || !key) return null;
  return createClient(url, key, { global: { fetch: secureFetch } });
}

function bytes(value: string) {
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export async function enableOfficePush() {
  if (!vapid || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const sb = client();
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return false;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vapid) });
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return false;
  const { data: member } = await sb.from('members').select('org_id').eq('id', userId).single();
  if (!member?.org_id) return false;
  const { error } = await sb.from('push_subscriptions').upsert({
    org_id: member.org_id,
    member_id: userId,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
  }, { onConflict: 'endpoint' });
  return !error;
}

export async function pushTeamUpdate(activityId: string) {
  const sb = client();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : undefined;
  if (!token) return;
  await fetch('/api/office-push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ id: activityId }),
  }).catch(() => undefined);
}

export async function showOfficeNotice(title: string, body: string, tag: string, href = '/') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body,
      tag,
      renotify: true,
      requireInteraction: true,
      silent: false,
      data: { href },
    } as NotificationOptions);
    return;
  }
  new Notification(title, { body, tag, requireInteraction: true } as NotificationOptions);
}
