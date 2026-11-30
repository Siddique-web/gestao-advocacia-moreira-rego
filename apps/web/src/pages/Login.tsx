import { useState, type FormEvent } from 'react';
import { DEMO_PASSWORD, useAppState, useStore } from '@adv/shared';
import { provider } from '../provider';
import { Field, Input, useAsync } from '../components/ui';

const DEMOS = [
  ['Administrador', 'admin@demo.co.mz'], ['Advogado', 'advogado@demo.co.mz'],
  ['Estagiário', 'estagiario@demo.co.mz'], ['Administrativo', 'administrativo@demo.co.mz'],
];

export default function Login() {
  const store = useStore();
  const { error: initError } = useAppState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAsync();

  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => store.signIn(email, password)); };

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <h1 className="login-brand"><img src="/logo.png" alt="Moreira Rêgo Advogado" /></h1>
        <p className="muted">Sistema de gestão do escritório · Beira, Moçambique</p>
        <div className="grid" style={{ marginTop: 18 }}>
          <Field label="E-mail"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></Field>
          <Field label="Palavra-passe"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
          <button className="btn" disabled={busy}>{busy ? 'A entrar…' : 'Entrar'}</button>
          {(error || initError) && <div className="alert" style={{ gridColumn: 'auto' }}>{error || initError}</div>}
        </div>
        {provider.mode === 'demo' && (
          <>
            <p className="muted" style={{ marginTop: 16, fontSize: 12 }}>Modo demo — palavra-passe <b>{DEMO_PASSWORD}</b>. Escolha um perfil:</p>
            <div className="demo-accounts">
              {DEMOS.map(([l, e]) => (
                <button type="button" key={e} className="btn ghost small" onClick={() => { setEmail(e); setPassword(DEMO_PASSWORD); }}>{l}</button>
              ))}
            </div>
          </>
        )}
      </form>
    </div>
  );
}
