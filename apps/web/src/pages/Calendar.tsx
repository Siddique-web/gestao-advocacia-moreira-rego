import { useMemo, useState, type FormEvent } from 'react';
import {
  ALERT_DAY_CHOICES, EVENT_TYPES, PARTIES, PARTY_LABEL, PRIORITIES, daysUntil, formatDateTime, formatMZN, formatTime, fromLocalInput, maputoDate, todayISO, toLocalInput,
  urgencyOf, URGENCY_LABEL, useDb, usePermission, useStore, formatDate, type CalendarEvent,
} from '@adv/shared';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, priorityTone, urgencyTone, useAsync, useDraft } from '../components/ui';
import { useI18n } from '../i18n';

const MONTHS_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const WEEKDAY_LONG = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function weekdayLong(iso: string) {
  const [yy, mm, dd] = iso.split('-').map(Number);
  return WEEKDAY_LONG[new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay()];
}

export default function CalendarPage() {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t } = useI18n();
  const [cursor, setCursor] = useState(todayISO().slice(0, 7));
  const [sel, setSel] = useState(todayISO());
  function choose(day: string) { setSel(day); }
  const [edit, setEdit] = useState<Partial<CalendarEvent> | null>(null);
  const [y, m] = cursor.split('-').map(Number);
  const startDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((startDow + dim) / 7) * 7 }, (_, i) => { const day = i - startDow + 1; return day >= 1 && day <= dim ? `${cursor}-${String(day).padStart(2, '0')}` : null; });
  const byDay = useMemo(() => { const o: Record<string, CalendarEvent[]> = {}; for (const e of db.events) (o[maputoDate(e.startAt)] ??= []).push(e); return o; }, [db.events]);
  const shift = (n: number) => { const idx = y * 12 + (m - 1) + n; setCursor(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`); };
  const dayEvents = (byDay[sel] ?? []).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const upcoming = db.events.filter((e) => !e.done && daysUntil(e.startAt) >= -30).sort((a, b) => a.startAt.localeCompare(b.startAt)).slice(0, 8);
  const toggleDone = (e: CalendarEvent) => store.save('events', { id: e.id, done: !e.done });

  return (
    <>
      <PageHeader title={t('cal_title')} subtitle={t('cal_sub')}
        actions={can('calendar', 'create') && <button className="btn" onClick={() => setEdit({ type: 'Pronúncia', priority: 'Alta', startAt: fromLocalInput(`${sel}T09:00`), done: false, alertDays: 5, alertOn: [5, 1], party: 'advogado', assigneeId: store.getState().session?.id })}>+ Novo evento</button>} />
      <div className="cal-layout">
        <Card>
          <div className="cal-nav">
            <div className="row gap">
              <button className="btn ghost small" onClick={() => shift(-1)} aria-label="Mês anterior">←</button>
              <button className="btn ghost small" onClick={() => shift(1)} aria-label="Mês seguinte">→</button>
              <button className="btn ghost small" onClick={() => { const t = todayISO(); setCursor(t.slice(0, 7)); choose(t); }}>Hoje</button>
            </div>
            <strong>{MONTHS_LONG[m - 1]} {y}</strong>
            <div className="cal-legend">
              <span className="dot Pronúncia">Pronúncia</span>
              <span className="dot Prazo">Prazo</span>
              <span className="dot Custo">Custo</span>
              <span className="dot Audiência">Audiência</span>
              <span className="dot">Reunião</span>
            </div>
          </div>
          <div className="cal">
            {WEEKDAYS.map((d, i) => <div key={d} className={'dow' + (i >= 5 ? ' weekend' : '')}>{d}</div>)}
            {cells.map((c, i) => c ? (
              <div key={c} className={'cell' + (i % 7 >= 5 ? ' weekend' : '') + (c === todayISO() ? ' today' : '') + (c === sel ? ' sel' : '')} onClick={() => choose(c)}>
                <b>{Number(c.slice(8))}</b>
                {(byDay[c] ?? []).slice(0, 2).map((e) => <span key={e.id} className={`dot ${e.type}${e.done ? ' done' : ''}`} title={e.title}>{e.title}</span>)}
                {(byDay[c]?.length ?? 0) > 2 && <span className="more">+{(byDay[c]?.length ?? 0) - 2}</span>}
              </div>) : <div key={i} className="cell off" />)}
          </div>
          <div className="day-sheet">
            <h3>{weekdayLong(sel)} · {formatDate(sel)}</h3>
            {dayEvents.length === 0 ? <Empty text="Nada programado neste dia." /> : dayEvents.map((e) => <EventRow key={e.id} e={e} onEdit={() => setEdit(e)} onToggle={() => toggleDone(e)} can={can('calendar', 'update')} />)}
          </div>
        </Card>
        <div className="cal-side">
          <Card title="Próximos e em atraso">
            {upcoming.length === 0 ? <Empty text="Sem prazos em aberto." /> : upcoming.map((e) => <EventRow key={e.id} e={e} showDate onEdit={() => { const day = maputoDate(e.startAt); setCursor(day.slice(0, 7)); choose(day); setEdit(e); }} onToggle={() => toggleDone(e)} can={can('calendar', 'update')} />)}
          </Card>
        </div>
      </div>
      {edit && <EventForm initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function EventRow({ e, onEdit, onToggle, can, showDate }: { e: CalendarEvent; onEdit: () => void; onToggle: () => void; can: boolean; showDate?: boolean }) {
  const db = useDb();
  const days = daysUntil(e.startAt); const u = urgencyOf(days);
  const proc = db.cases.find((c) => c.id === e.caseId)?.number;
  const who = db.members.find((m) => m.id === e.assigneeId)?.name;
  return (
    <div className="event-row">
      <div className="event-time">{formatTime(e.startAt)}</div>
      <div className="event-main" onClick={onEdit}>
        <strong style={{ textDecoration: e.done ? 'line-through' : 'none' }}>{e.title}</strong>
        <div className="muted">{[showDate ? formatDate(e.startAt) : '', e.location, proc, who].filter(Boolean).join(' · ')}</div>
        {e.notes && <div className="muted">{e.notes}</div>}
        <div className="row gap wrap" style={{ marginTop: 4 }}>
          <Badge tone="purple">{e.type}</Badge>
          <Badge tone={priorityTone(e.priority)}>{e.priority}</Badge>
          {e.party && <Badge>{PARTY_LABEL[e.party]}</Badge>}
          {e.amount != null && <Badge tone="amber">{formatMZN(e.amount)}</Badge>}
          {!e.done && e.type !== 'Reunião' && days <= 7 && <Badge tone={urgencyTone(u)}>{URGENCY_LABEL[u]}</Badge>}
          <Badge tone={e.done ? 'green' : 'neutral'}>{e.done ? 'Cumprido' : 'Por cumprir'}</Badge>
        </div>
        {db.activity.filter((a) => a.entity === 'events' && a.entityId === e.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1).map((a) => (
          <div className="muted" key={a.id}>{a.from ? `${a.from} → ${a.to}` : a.to} · {db.members.find((m) => m.id === a.authorId)?.name ?? 'Utilizador'} · {formatDateTime(a.at)}</div>
        ))}
      </div>
      {can && <button className="btn ghost small" onClick={onToggle}>{e.done ? 'Reabrir' : 'Concluir'}</button>}
    </div>
  );
}

function EventForm({ initial, onClose }: { initial: Partial<CalendarEvent>; onClose: () => void }) {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t } = useI18n();
  const [d, set] = useDraft<Partial<CalendarEvent>>(initial);
  const [e1, setE1] = useState('');
  const { busy, error, run } = useAsync();
  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!d.title?.trim()) return setE1('Obrigatório');
    void run(async () => { await store.save('events', d); onClose(); });
  }
  return (
    <Modal title={d.id ? 'Editar evento' : 'Novo evento'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Título" error={e1} span><Input value={d.title ?? ''} onChange={(e) => set('title', e.target.value)} /></Field>
        <Field label="Tipo"><select className="input" value={d.type} onChange={(e) => set('type', e.target.value as CalendarEvent['type'])}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Prioridade"><select className="input" value={d.priority} onChange={(e) => set('priority', e.target.value as CalendarEvent['priority'])}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Quem tem de cumprir"><select className="input" value={d.party ?? 'advogado'} onChange={(e) => set('party', e.target.value as CalendarEvent['party'])}>{PARTIES.map((p) => <option key={p} value={p}>{PARTY_LABEL[p]}</option>)}</select></Field>
        <Field label={t('alert_when')} span>
          <div className="day-picks">
            {ALERT_DAY_CHOICES.map((n) => {
              const picked = d.alertOn ?? (d.alertDays ? [d.alertDays] : [5]);
              const on = picked.includes(n);
              return <label key={n}><input type="checkbox" checked={on} onChange={() => {
                const next = on ? picked.filter((x) => x !== n) : [...picked, n];
                const safe = next.length ? next : [n];
                set('alertOn', safe);
                set('alertDays', Math.max(...safe));
              }} />{n} {n === 1 ? t('day') : t('days')}</label>;
            })}
          </div>
        </Field>
        {d.type === 'Custo' && <Field label="Valor a cumprir (MZN)" span><Input inputMode="decimal" value={d.amount != null ? String(d.amount) : ''} onChange={(e) => set('amount', e.target.value ? Number(e.target.value.replace(',', '.')) : undefined)} /></Field>}
        <Field label="Data e hora (Beira)"><Input type="datetime-local" value={toLocalInput(d.startAt)} onChange={(e) => e.target.value && set('startAt', fromLocalInput(e.target.value))} /></Field>
        <Field label="Local"><Input value={d.location ?? ''} onChange={(e) => set('location', e.target.value)} /></Field>
        <Field label="Processo"><select className="input" value={d.caseId ?? ''} onChange={(e) => set('caseId', e.target.value || undefined)}><option value="">—</option>{db.cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}</select></Field>
        <Field label="Cliente"><select className="input" value={d.clientId ?? ''} onChange={(e) => set('clientId', e.target.value || undefined)}><option value="">—</option>{db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Responsável" span><select className="input" value={d.assigneeId ?? ''} onChange={(e) => set('assigneeId', e.target.value || undefined)}><option value="">—</option>{db.members.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Notas" span><textarea className="input" value={d.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions">
          {d.id && can('calendar', 'delete') && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Eliminar evento?')) void run(async () => { await store.remove('events', d.id!); onClose(); }); }}>Eliminar</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={busy}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
