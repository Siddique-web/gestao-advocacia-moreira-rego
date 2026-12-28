const push = require('./office-push');

function maputoToday() {
  return new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
}

function daysUntil(due) {
  const day = String(due).slice(0, 10);
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${maputoToday()}T00:00:00Z`)) / 86400000);
}

function leadsOf(member, event) {
  if (Array.isArray(event?.alert_on) && event.alert_on.length) return event.alert_on.map(Number);
  if (event?.alert_days) return [Number(event.alert_days)];
  if (Array.isArray(member.alert_days) && member.alert_days.length) return member.alert_days.map(Number);
  return [5];
}

function hits(days, leads) {
  return days <= 0 || leads.includes(days);
}

module.exports = async (req, res) => {
  const secret = (process.env.CRON_SECRET || '').trim();
  const auth = String(req.headers.authorization || '');
  if (secret && auth !== `Bearer ${secret}`) return res.status(401).json({ error: 'Sem autorização.' });
  const sb = push.admin();
  if (!sb) return res.status(503).json({ error: 'O envio fora do site ainda não está configurado.' });

  const today = maputoToday();
  let sent = 0;

  const { data: pending } = await sb.from('activity').select('*').is('pushed_at', null).order('at', { ascending: true }).limit(40);
  for (const row of pending || []) {
    const { data: author } = await sb.from('members').select('name').eq('id', row.author_id).maybeSingle();
    const { data: members } = await sb.from('members').select('id').eq('org_id', row.org_id).eq('status', 'Ativo');
    const targets = (members || []).map((m) => m.id).filter((id) => id !== row.author_id);
    sent += await push.sendTo(sb, targets, push.notice(row, author?.name));
    await sb.from('activity').update({ pushed_at: new Date().toISOString() }).eq('id', row.id);
  }

  const { data: members } = await sb.from('members').select('id, org_id, alert_days, alert_sound, status').eq('status', 'Ativo');
  for (const member of members || []) {
    const [{ data: events }, { data: tasks }, { data: invoices }, { data: clients }] = await Promise.all([
      sb.from('calendar_events').select('*').eq('org_id', member.org_id),
      sb.from('tasks').select('*').eq('org_id', member.org_id),
      sb.from('invoices').select('*').eq('org_id', member.org_id),
      sb.from('clients').select('id, name').eq('org_id', member.org_id),
    ]);
    const clientName = (id) => (clients || []).find((c) => c.id === id)?.name || 'Cliente';
    const due = [];
    for (const event of events || []) {
      if (event.done || event.type === 'Reunião') continue;
      const days = daysUntil(event.start_at);
      if (!hits(days, leadsOf(member, event))) continue;
      due.push({
        key: `e:${event.id}:${days}`,
        title: event.title,
        body: `${event.type}: ${days < 0 ? `${Math.abs(days)} dia(s) em atraso` : days === 0 ? 'é hoje' : `faltam ${days} dia(s)`}.`,
      });
    }
    for (const task of tasks || []) {
      if (task.status === 'Concluído' || !task.due_date) continue;
      const days = daysUntil(task.due_date);
      if (!hits(days, leadsOf(member))) continue;
      due.push({
        key: `t:${task.id}:${days}`,
        title: task.title,
        body: `Tarefa: ${days < 0 ? `${Math.abs(days)} dia(s) em atraso` : days === 0 ? 'é hoje' : `faltam ${days} dia(s)`}.`,
      });
    }
    for (const invoice of invoices || []) {
      if (invoice.status === 'Pago') continue;
      const days = daysUntil(invoice.due_date);
      if (!(days < 0 || hits(days, leadsOf(member)))) continue;
      due.push({
        key: `i:${invoice.id}:${today}`,
        title: `${clientName(invoice.client_id)} ainda não pagou`,
        body: `Fatura ${invoice.number}: ${invoice.amount} MT. ${days < 0 ? `A data limite ${invoice.due_date} já passou.` : `Devia ser paga até ${invoice.due_date}.`}`,
      });
    }
    for (const alert of due) {
      const { data: already } = await sb.from('alert_deliveries').select('alert_key').eq('member_id', member.id).eq('alert_key', alert.key).eq('day', today).maybeSingle();
      if (already) continue;
      sent += await push.sendTo(sb, [member.id], { title: alert.title, body: alert.body, tag: alert.key, href: '/' });
      await sb.from('alert_deliveries').insert({ member_id: member.id, alert_key: alert.key, day: today });
    }
  }

  return res.status(200).json({ sent });
};
