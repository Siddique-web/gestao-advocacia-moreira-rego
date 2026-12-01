import { useMemo, useState, type FormEvent } from 'react';
import { ACTIVE_STATUSES, ROLES, ROLE_LABEL, caseLoad, isValidEmail, isValidPhoneMZ, useDb, usePermission, useStore, type Member } from '@adv/shared';
import { Badge, Card, Field, Input, Modal, PageHeader, useAsync, useDraft } from '../components/ui';
import { exportExcel, exportPdf } from '../exportDoc';
import { useI18n } from '../i18n';
import { staffSections } from '../staffReport';

export default function Team() {
  const db = useDb(); const store = useStore(); const can = usePermission(); const { t, lang } = useI18n();
  const load = useMemo(() => caseLoad(db), [db]);
  const send = (kind: 'pdf' | 'xls', id?: string) => {
    const report = staffSections(db, lang, id);
    const file = id ? `desempenho-${id}` : 'desempenho-equipa';
    if (kind === 'pdf') void exportPdf(report.title, report.sections, lang);
    else void exportExcel(`${file}.xls`, report.title, report.sections, lang);
  };
  const [edit, setEdit] = useState<Partial<Member> | null>(null);
  const demo = store.provider.mode === 'demo';
  return (
    <>
      <PageHeader title={t('team_title')} subtitle={t('team_sub')}
        actions={<>
          <button className="btn ghost" onClick={() => send('pdf')}>PDF {t('staff')}</button>
          <button className="btn" onClick={() => send('xls')}>Excel {t('staff')}</button>
          {can('team', 'create') && demo && <button className="btn" onClick={() => setEdit({ role: 'advogado', status: 'Ativo' })}>+ Novo membro</button>}
        </>} />
      {!demo && can('team', 'create') && <div className="card muted">Para adicionar membros no modo nuvem, crie o login em Supabase Auth e insira o perfil em <code>members</code> (ver README). Aqui pode editar perfis existentes.</div>}
      <Card>
        <div className="table-wrap"><table className="cards">
          <thead><tr><th>Membro</th><th>Papel</th><th>Cédula / OAM</th><th>Contacto</th><th>Casos ativos</th><th>Casos total</th><th>Tarefas abertas</th><th>Estado</th><th>{t('staff')}</th></tr></thead>
          <tbody>{load.map(({ member: m, activeCases, totalCases, openTasks }) => (
            <tr key={m.id} className={can('team', 'update') ? 'click' : ''} onClick={() => can('team', 'update') && setEdit(m)}>
              <td data-label="Membro"><strong>{m.name}</strong><div className="muted">{m.email}</div></td><td data-label="Papel"><Badge tone="blue">{ROLE_LABEL[m.role]}</Badge></td>
              <td data-label="Cédula">{m.professionalId ?? '—'}</td><td data-label="Contacto">{m.phone}</td><td data-label="Casos ativos">{activeCases}</td><td data-label="Casos total">{totalCases}</td><td data-label="Tarefas">{openTasks}</td>
              <td data-label="Estado"><Badge tone={m.status === 'Ativo' ? 'green' : 'neutral'}>{m.status}</Badge></td>
              <td data-label={t('staff')} onClick={(e) => e.stopPropagation()}><button className="btn ghost small" type="button" onClick={() => send('pdf', m.id)}>PDF</button></td></tr>))}</tbody>
        </table></div>
      </Card>
      {edit && <MemberForm initial={edit} demo={demo} onClose={() => setEdit(null)} />}
    </>
  );
}

function MemberForm({ initial, demo, onClose }: { initial: Partial<Member>; demo: boolean; onClose: () => void }) {
  const store = useStore();
  const [d, set] = useDraft<Partial<Member>>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, error, run } = useAsync();
  function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {};
    if (!d.name?.trim()) x.name = 'Obrigatório'; if (!isValidEmail(d.email ?? '')) x.email = 'E-mail inválido';
    if (d.phone && !isValidPhoneMZ(d.phone)) x.phone = 'Formato: +258 8X XXX XXXX';
    if ((d.role === 'advogado' || d.role === 'administrador') && !d.professionalId?.trim()) x.professionalId = 'Indique a cédula / nº OAM';
    setErrs(x); if (Object.keys(x).length) return;
    void run(async () => { await store.save('members', d); onClose(); });
  }
  return (
    <Modal title={d.id ? 'Editar membro' : 'Novo membro'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Nome" error={errs.name} span><Input value={d.name ?? ''} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="E-mail" error={errs.email}><Input type="email" value={d.email ?? ''} onChange={(e) => set('email', e.target.value)} disabled={!!d.id && !demo} /></Field>
        <Field label="Telefone" error={errs.phone}><Input value={d.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Papel"><select className="input" value={d.role} onChange={(e) => set('role', e.target.value as Member['role'])}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
        <Field label="Estado"><select className="input" value={d.status} onChange={(e) => set('status', e.target.value as Member['status'])}>{ACTIVE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Identificação única do advogado (Cédula / OAM)" error={errs.professionalId} span><Input value={d.professionalId ?? ''} onChange={(e) => set('professionalId', e.target.value)} /></Field>
        {error && <div className="alert">{error}</div>}
        <div className="form-actions"><button type="button" className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" disabled={busy}>Guardar</button></div>
      </form>
    </Modal>
  );
}
