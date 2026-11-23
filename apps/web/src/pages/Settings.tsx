import { useState, type FormEvent } from 'react';
import { ROLE_LABEL, isValidPhoneMZ, useSession, useStore } from '@adv/shared';
import { Card, Field, Input, PageHeader, useAsync } from '../components/ui';
import { provider } from '../provider';

export default function Settings() {
  const me = useSession()!; const store = useStore();
  const [name, setName] = useState(me.name); const [phone, setPhone] = useState(me.phone ?? ''); const [pid, setPid] = useState(me.professionalId ?? '');
  const [avatar, setAvatar] = useState(me.avatarUrl); const [msg, setMsg] = useState('');
  const { busy, error, run, setError } = useAsync();

  function pick(f?: File) {
    if (!f) return;
    if (f.size > 300 * 1024) return setError('Avatar até 300 KB.');
    const r = new FileReader(); r.onload = () => setAvatar(String(r.result)); r.readAsDataURL(f);
  }
  function submit(e: FormEvent) {
    e.preventDefault(); setMsg('');
    if (!name.trim()) return setError('O nome é obrigatório.');
    if (phone && !isValidPhoneMZ(phone)) return setError('Telefone inválido (+258 8X XXX XXXX).');
    void run(async () => { await store.updateOwnProfile({ name, phone, professionalId: pid, avatarUrl: avatar }); setMsg('Perfil atualizado.'); });
  }

  return (
    <>
      <PageHeader title="Configurações e perfil" />
      <Card title="O meu perfil">
        <form className="form" onSubmit={submit}>
          <div className="span2 row gap"><div className="avatar" style={{ width: 64, height: 64, fontSize: 24 }}>{avatar ? <img src={avatar} alt="" /> : me.name.charAt(0)}</div>
            <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} /></div>
          <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="E-mail"><Input value={me.email} disabled /></Field>
          <Field label="Cargo / Papel"><Input value={ROLE_LABEL[me.role]} disabled /></Field>
          <Field label="Telefone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Identificação única do advogado (Cédula / OAM)" span><Input value={pid} onChange={(e) => setPid(e.target.value)} /></Field>
          {error && <div className="alert">{error}</div>}{msg && <div className="span2 live">{msg}</div>}
          <div className="form-actions"><button className="btn" disabled={busy}>Guardar perfil</button></div>
        </form>
      </Card>
      <Card title="Sessão e dados">
        <p className="muted">Papel <b>{ROLE_LABEL[me.role]}</b> — o acesso a cada módulo é controlado por RBAC (interface) e Row Level Security (base de dados). Fuso horário: Africa/Maputo (UTC+2). Moeda: MZN.</p>
        {provider.mode === 'demo' && <button className="btn danger" onClick={async () => { if (confirm('Repor todos os dados de demonstração?')) { await (provider as any).reset(); location.reload(); } }}>Repor dados demo</button>}
      </Card>
    </>
  );
}
