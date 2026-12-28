const { createClient } = require('@supabase/supabase-js');
const webpush = require('web-push');

function env(name) {
  return (process.env[name] || '').trim();
}

function admin() {
  const url = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readyPush() {
  const pub = env('VAPID_PUBLIC_KEY') || env('VITE_VAPID_PUBLIC_KEY');
  const priv = env('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return false;
  webpush.setVapidDetails('mailto:kingbave0@gmail.com', pub, priv);
  return true;
}

async function sendTo(sb, memberIds, payload) {
  if (!memberIds.length || !readyPush()) return 0;
  const { data } = await sb.from('push_subscriptions').select('*').in('member_id', memberIds);
  let sent = 0;
  for (const row of data || []) {
    try {
      await webpush.sendNotification({
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      }, JSON.stringify(payload));
      sent += 1;
    } catch (err) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        await sb.from('push_subscriptions').delete().eq('id', row.id);
      }
    }
  }
  return sent;
}

function notice(row, author) {
  const kinds = {
    members: 'Equipa', clients: 'Cliente', cases: 'Processo', caseEvents: 'Andamento', tasks: 'Tarefa',
    events: 'Prazo', documents: 'Documento', transactions: 'Movimento', invoices: 'Fatura', provisionMoves: 'Provisão',
  };
  const change = row.from ? `${row.from} → ${row.to}` : row.to;
  return {
    title: `${author || 'Alguém'} · ${kinds[row.entity] || 'Registo'}`,
    body: `${row.title}. ${change}.`,
    tag: `act:${row.id}`,
    href: '/',
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método inválido.' });
  const sb = admin();
  if (!sb) return res.status(503).json({ error: 'O envio fora do site ainda não está configurado.' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sessão em falta.' });
  const userClient = createClient(env('SUPABASE_URL') || env('VITE_SUPABASE_URL'), env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData } = await userClient.auth.getUser(token);
  const uid = userData?.user?.id;
  if (!uid) return res.status(401).json({ error: 'Sessão inválida.' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const id = body.id;
  if (!id) return res.status(400).json({ error: 'Falta a actualização.' });
  const { data: row } = await sb.from('activity').select('*').eq('id', id).maybeSingle();
  if (!row || row.author_id !== uid) return res.status(404).json({ error: 'Actualização não encontrada.' });
  const { data: author } = await sb.from('members').select('name, org_id').eq('id', uid).maybeSingle();
  const { data: members } = await sb.from('members').select('id').eq('org_id', row.org_id).eq('status', 'Ativo');
  const targets = (members || []).map((m) => m.id).filter((memberId) => memberId !== uid);
  const sent = await sendTo(sb, targets, notice(row, author?.name));
  await sb.from('activity').update({ pushed_at: new Date().toISOString() }).eq('id', row.id);
  return res.status(200).json({ sent });
};

module.exports.sendTo = sendTo;
module.exports.admin = admin;
module.exports.readyPush = readyPush;
module.exports.notice = notice;
