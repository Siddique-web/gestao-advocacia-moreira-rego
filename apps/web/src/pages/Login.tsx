import { useState, type FormEvent } from 'react';
import { useAppState, useStore } from '@adv/shared';
import { Field, Input, useAsync } from '../components/ui';
import { LanguageButton, useI18n } from '../i18n';

export default function Login() {
  const store = useStore();
  const { error: initError } = useAppState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAsync();
  const { t, lang } = useI18n();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await store.signIn(email, password);
      await rememberOnDevice(email, password);
    });
  };

  return (
    <div className="login">
      <form className="login-card" method="post" autoComplete="on" onSubmit={submit}>
        <div className="row between"><h1 className="login-brand"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Moreira Rêgo Advogado" /></h1><LanguageButton /></div>
        <p className="muted">{lang === 'en' ? 'Office management · Beira, Mozambique' : 'Sistema de gestão do escritório · Beira, Moçambique'}</p>
        <div className="grid" style={{ marginTop: 18 }}>
          <Field label="E-mail"><Input type="email" name="username" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></Field>
          <Field label={t('password')}><Input type="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
          <button className="btn" disabled={busy}>{busy ? t('entering') : t('enter')}</button>
          {(error || initError) && <div className="alert" style={{ gridColumn: 'auto' }}>{error || initError}</div>}
        </div>
        {store.provider.mode === 'demo' && <p className="muted" style={{ marginTop: 14 }}>{lang === 'en' ? 'This device keeps its own copy. The shared office starts after Supabase is connected.' : 'Este aparelho guarda uma cópia só dele. O escritório partilhado começa quando o Supabase estiver ligado.'}</p>}
      </form>
    </div>
  );
}

async function rememberOnDevice(email: string, password: string) {
  const Box = (window as unknown as { PasswordCredential?: new (data: { id: string; password: string; name: string }) => Credential }).PasswordCredential;
  if (!Box || !navigator.credentials?.store) return;
  try { await navigator.credentials.store(new Box({ id: email, password, name: email })); } catch { /* o telemóvel pode recusar guardar a senha */ }
}
