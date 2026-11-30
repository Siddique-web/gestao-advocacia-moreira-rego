import { useState, type ReactNode, type InputHTMLAttributes } from 'react';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="btn ghost" onClick={onClose} aria-label="Fechar">✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, error, children, span }: { label: string; error?: string; children: ReactNode; span?: boolean }) {
  return (
    <label className={'field' + (span ? ' span2' : '')}>
      <span>{label}</span>
      {children}
      {error && <em className="err">{error}</em>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input className="input" {...p} />;

export type Tone = 'neutral' | 'green' | 'red' | 'amber' | 'blue' | 'purple';
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>;

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: Tone }) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) => (
  <div className="page-head">
    <div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
    <div className="page-actions">{actions}</div>
  </div>
);
export const Empty = ({ text }: { text: string }) => <div className="empty">{text}</div>;
export const Card = ({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) => (
  <section className="card">{(title || actions) && <div className="card-head"><h3>{title}</h3>{actions}</div>}{children}</section>
);

/** Rascunho de formulário com setter por chave */
export function useDraft<T extends object>(initial: T) {
  const [draft, setDraft] = useState<T>(initial);
  const set = <K extends keyof T>(k: K, v: T[K]) => setDraft((d) => ({ ...d, [k]: v }));
  return [draft, set, setDraft] as const;
}

export function useAsync() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await fn(); return true; } catch (e: any) { setError(e?.message ?? 'Erro inesperado'); return false; } finally { setBusy(false); }
  }
  return { busy, error, run, setError };
}

export const priorityTone = (p: string): Tone => (p === 'Urgente' ? 'red' : p === 'Alta' ? 'amber' : p === 'Média' ? 'blue' : 'neutral');
export const caseTone = (s: string): Tone => (s === 'Encerrado' ? 'neutral' : s === 'Suspenso' ? 'amber' : s === 'Em Andamento' ? 'blue' : 'green');
export const invoiceTone = (s: string): Tone => (s === 'Pago' ? 'green' : s === 'Vencido' ? 'red' : 'amber');
export const urgencyTone = (u: string): Tone => (u === 'vencido' ? 'red' : u === 'hoje' || u === 'urgente' ? 'amber' : u === 'proximo' ? 'blue' : 'neutral');

export const CHART_COLORS = ['#7b5cff', '#49b4ff', '#c084fc', '#34d399', '#fb7185', '#fbbf24', '#818cf8', '#22d3ee'];

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
