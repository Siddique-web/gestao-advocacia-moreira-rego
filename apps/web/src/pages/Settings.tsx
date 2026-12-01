import { useState, type FormEvent } from 'react';
import { ALERT_DAY_CHOICES, REST_CIPHER, REST_ITERATIONS, REST_KDF, REST_SIGNATURE, ROLE_LABEL, isValidPhoneMZ, useSession, useStore } from '@adv/shared';
import { Card, Field, Input, PageHeader, useAsync } from '../components/ui';
import { provider } from '../provider';
import { readAlertPrefs, writeAlertPrefs } from '../alertPrefs';
import { useI18n } from '../i18n';

export default function Settings() {
  const me = useSession()!; const store = useStore();
  const [name, setName] = useState(me.name); const [phone, setPhone] = useState(me.phone ?? ''); const [pid, setPid] = useState(me.professionalId ?? '');
  const [avatar, setAvatar] = useState(me.avatarUrl); const [msg, setMsg] = useState('');
  const { busy, error, run, setError } = useAsync();
  const [prefs, setPrefs] = useState(readAlertPrefs);
  const { t } = useI18n();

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
      <PageHeader title={t('set_title')} />
      <Card title="O meu perfil">
        <form className="form" onSubmit={submit}>
          <div className="span2 row gap"><div className="avatar" style={{ width: 64, height: 64, fontSize: 24 }}>{avatar ? <img src={avatar} alt="" /> : me.name.charAt(0)}</div>
            <label className="btn ghost">Escolher fotografia<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} /></label></div>
          <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="E-mail"><Input value={me.email} disabled /></Field>
          <Field label="Cargo / Papel"><Input value={ROLE_LABEL[me.role]} disabled /></Field>
          <Field label="Telefone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Identificação única do advogado (Cédula / OAM)" span><Input value={pid} onChange={(e) => setPid(e.target.value)} /></Field>
          {error && <div className="alert">{error}</div>}{msg && <div className="span2 live">{msg}</div>}
          <div className="form-actions"><button className="btn" disabled={busy}>Guardar perfil</button></div>
        </form>
      </Card>
      <Card title={t('alert_title')}>
        <p className="muted">{t('alert_help')}</p>
        <div className="form" style={{ marginTop: 12 }}>
          <Field label={t('alert_when')} span>
            <div className="day-picks">
              {ALERT_DAY_CHOICES.map((n) => {
                const on = prefs.days.includes(n);
                return <label key={n}><input type="checkbox" checked={on} onChange={() => {
                  const days = on ? prefs.days.filter((d) => d !== n) : [...prefs.days, n];
                  const next = { ...prefs, days: days.length ? days : [n] };
                  setPrefs(next); writeAlertPrefs(next);
                }} />{n} {n === 1 ? t('day') : t('days')}</label>;
              })}
            </div>
          </Field>
          <Field label={t('alert_sound')} span>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={prefs.sound} onChange={(e) => { const next = { ...prefs, sound: e.target.checked }; setPrefs(next); writeAlertPrefs(next); }} />{t('alert_sound_label')}</label>
          </Field>
        </div>
      </Card>
      <Card title="Proteção dos dados">
        <p className="muted">Em trânsito o escritório só comunica por HTTPS. O alojamento oferece TLS 1.3 com AES-256-GCM e ChaCha20-Poly1305, e a troca de chaves é ECDHE. SSL, TLS 1.0 e TLS 1.1 não são aceites. No site publicado, o navegador fica obrigado a continuar em HTTPS.</p>
        <p className="muted">Neste aparelho, a carteira e os ficheiros ficam cifrados com {REST_CIPHER}. A chave sai da palavra-passe ({REST_KDF}, {REST_ITERATIONS.toLocaleString('pt-PT')} voltas) e cada gravação é assinada com {REST_SIGNATURE}. A sessão mantém-se neste telemóvel até tocar em Sair. A palavra-passe fica no gestor de senhas do telemóvel, não escrita ao lado dos processos. Na nuvem, a ligação ao servidor é HTTPS e o disco fica cifrado pelo alojamento.</p>
      </Card>
      <Card title="Sessão e dados">
        <p className="muted">Papel <b>{ROLE_LABEL[me.role]}</b> — o acesso a cada módulo é controlado por RBAC (interface) e Row Level Security (base de dados). Sede: Beira, Moçambique. Hora local: UTC+2. Moeda: MZN.</p>
        {provider.mode === 'demo' && <button className="btn danger" onClick={async () => { if (confirm('Repor todos os dados de demonstração?')) { await (provider as any).reset(); location.reload(); } }}>Repor dados demo</button>}
      </Card>
    </>
  );
}
