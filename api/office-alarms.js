const push = require('./office-push');

function maputoToday() {
  return new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
}

function maputoDay(input) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return maputoToday();
  return new Date(time + 2 * 3600 * 1000).toISOString().slice(0, 10);
}

function formatDay(input) {
  const [y, m, d] = maputoDay(input).split('-');
  return `${d}/${m}/${y}`;
}

function formatWhen(input) {
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return formatDay(input);
  const clock = new Date(time + 2 * 3600 * 1000).toISOString().slice(11, 16);
  return `${formatDay(input)} ${clock}`;
}

function daysUntil(due) {
  const day = maputoDay(due);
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

function whenText(days) {
  if (days < 0) return `${Math.abs(days)} dia(s) em atraso`;
  if (days === 0) return 'é hoje';
  if (days === 1) return 'falta 1 dia';
  return `faltam ${days} dias`;
}

function money(value) {
  const amount = Number(value) || 0;
  const [whole, cents] = amount.toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${cents} MT`;
}

function who(party) {
  if (party === 'cliente') return 'Cliente';
  if (party === 'ambos') return 'Cliente e advogado';
  return 'Advogado responsável';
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
    if (member.alert_sound === false) continue;
    const [{ data: events }, { data: tasks }, { data: invoices }, { data: clients }, { data: cases }] = await Promise.all([
      sb.from('calendar_events').select('*').eq('org_id', member.org_id),
      sb.from('tasks').select('*').eq('org_id', member.org_id),
      sb.from('invoices').select('*').eq('org_id', member.org_id),
      sb.from('clients').select('id, name').eq('org_id', member.org_id),
      sb.from('cases').select('id, number').eq('org_id', member.org_id),
    ]);
    const clientName = (id) => (clients || []).find((c) => c.id === id)?.name || '';
    const caseNumber = (id) => (cases || []).find((c) => c.id === id)?.number || '';
    const due = [];
    for (const event of events || []) {
      if (event.done || event.type === 'Reunião') continue;
      const days = daysUntil(event.start_at);
      if (!hits(days, leadsOf(member, event))) continue;
      const body = [
        `${event.type}: ${whenText(days)}. Data: ${formatWhen(event.start_at)}.`,
        `Quem cumpre: ${who(event.party)}.`,
        caseNumber(event.case_id) ? `Processo ${caseNumber(event.case_id)}.` : '',
        clientName(event.client_id) ? `Cliente ${clientName(event.client_id)}.` : '',
        event.location ? `Local: ${event.location}.` : '',
        event.amount ? `Valor ${money(event.amount)}.` : '',
        event.notes || '',
        event.type === 'Pronúncia' ? 'Sem resposta a tempo há risco de multa.' : '',
        event.type === 'Reação' ? 'Reaja dentro do prazo.' : '',
      ].filter(Boolean).join(' ');
      due.push({ key: `e:${event.id}:${days}`, title: event.title, body, href: '/calendario' });
    }
    for (const task of tasks || []) {
      if (task.status === 'Concluído' || !task.due_date) continue;
      const days = daysUntil(task.due_date);
      if (!hits(days, leadsOf(member))) continue;
      due.push({
        key: `t:${task.id}:${days}`,
        title: task.title,
        body: `Tarefa: ${whenText(days)}. Data: ${formatDay(task.due_date)}.${caseNumber(task.case_id) ? ` Processo ${caseNumber(task.case_id)}.` : ''}${task.description ? ` ${task.description}` : ''}`,
        href: '/tarefas',
      });
    }
    for (const invoice of invoices || []) {
      if (invoice.status === 'Pago') continue;
      const days = daysUntil(invoice.due_date);
      if (!(days < 0 || hits(days, leadsOf(member)))) continue;
      due.push({
        key: `i:${invoice.id}:${today}`,
        title: `${clientName(invoice.client_id) || 'Cliente'} ainda não pagou`,
        body: `Fatura ${invoice.number}: ${money(invoice.amount)}. ${days < 0 ? `A data limite ${formatDay(invoice.due_date)} já passou.` : `Devia ser paga até ${formatDay(invoice.due_date)}.`} ${whenText(days)}.${caseNumber(invoice.case_id) ? ` Processo ${caseNumber(invoice.case_id)}.` : ''}`,
        href: '/financeiro',
      });
    }
    for (const alert of due) {
      const { data: already } = await sb.from('alert_deliveries').select('alert_key').eq('member_id', member.id).eq('alert_key', alert.key).eq('day', today).maybeSingle();
      if (already) continue;
      const delivered = await push.sendTo(sb, [member.id], { title: alert.title, body: alert.body, tag: alert.key, href: alert.href });
      if (delivered > 0) {
        sent += delivered;
        await sb.from('alert_deliveries').insert({ member_id: member.id, alert_key: alert.key, day: today });
      }
    }
  }

  return res.status(200).json({ sent });
};
