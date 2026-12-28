import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Member, Row, TableName } from './types';
import { TABLES, emptyDb } from './types';
import type { Change, DataProvider, UploadInput } from './provider';
import { uid } from './format';

/** Mapeamento nome-no-TS -> tabela no Postgres */
export const TABLE_DB: Record<TableName, string> = {
  members: 'members', clients: 'clients', cases: 'cases', caseEvents: 'case_events', tasks: 'tasks',
  events: 'calendar_events', documents: 'documents', transactions: 'transactions', invoices: 'invoices',
  activity: 'activity', provisionMoves: 'provision_moves',
};
const DB_TABLE_TO_TS = Object.fromEntries(Object.entries(TABLE_DB).map(([k, v]) => [v, k])) as Record<string, TableName>;

const toSnake = (s: string) => s.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const NUMERIC_KEYS = new Set(['value', 'amount', 'size', 'version', 'alertDays']);
const fromRow = (r: Record<string, any>) => {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(r)) {
    const key = toCamel(k);
    if (v === null) { out[key] = undefined; continue; }
    out[key] = typeof v === 'string' && NUMERIC_KEYS.has(key) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  }
  return out;
};
const explain = (message: string, code?: string) => {
  if (code === '23503') return 'Este registo ainda está ligado a outro. Retire essa ligação antes de eliminar.';
  if (code === '23505') return 'Já existe um registo com este número. Use outro número.';
  if (code === '42501' || /row-level security/i.test(message)) return 'Sem permissão para executar esta ação.';
  if (/email not confirmed/i.test(message)) return 'Esta conta ainda não foi confirmada no Supabase.';
  if (/jwt|not authenticated/i.test(message)) return 'A sessão expirou. Entre outra vez.';
  return message;
};
const toRow = (r: Record<string, any>) => {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(r)) {
    if (['orgId', 'createdAt', 'updatedAt', 'id'].includes(k) || v === undefined) continue;
    out[toSnake(k)] = v;
  }
  return out;
};

/** Provider Supabase: Auth (e-mail/senha), Postgres + RLS, Realtime (postgres_changes) e Storage. */
export function createSupabaseProvider(client: SupabaseClient, bucket = 'documents'): DataProvider {
  let orgId = '';

  async function memberFor(userId: string): Promise<Member> {
    const { data, error } = await client.from('members').select('*').eq('id', userId).single();
    if (error || !data) throw new Error('Perfil não encontrado. Peça ao administrador para criar o seu acesso.');
    const m = fromRow(data) as unknown as Member;
    if (m.status !== 'Ativo') { await client.auth.signOut(); throw new Error('Conta inativa. Contacte o administrador.'); }
    orgId = m.orgId;
    return m;
  }

  return {
    mode: 'cloud',
    async getSession() {
      const { data } = await client.auth.getSession();
      return data.session ? memberFor(data.session.user.id) : null;
    },
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) {
        if (error && /confirm/i.test(error.message)) throw new Error(explain(error.message));
        throw new Error('E-mail ou palavra-passe inválidos.');
      }
      return memberFor(data.user.id);
    },
    async signOut() { await client.auth.signOut(); },
    async loadAll() {
      const db: any = emptyDb();
      await Promise.all(TABLES.map(async (t) => {
        const { data, error } = await client.from(TABLE_DB[t]).select('*');
        if (error) throw new Error(`Falha ao carregar ${t}: ${explain(error.message, error.code)}`);
        db[t] = (data ?? []).map(fromRow);
      }));
      return db as Database;
    },
    async upsert<K extends TableName>(table: K, row: Partial<Row<K>>): Promise<Row<K>> {
      const t = TABLE_DB[table];
      const payload = toRow(row as any);
      const q = row.id
        ? client.from(t).update(payload).eq('id', row.id)
        : client.from(t).insert(payload);
      const { data, error } = await q.select().single();
      if (error) throw new Error(explain(error.message, error.code));
      return fromRow(data) as Row<K>;
    },
    async remove(table, id) {
      const { error } = await client.from(TABLE_DB[table]).delete().eq('id', id);
      if (error) throw new Error(explain(error.message, error.code));
    },
    subscribe(listener) {
      const onChange = (p: { eventType: string; table: string; new: Record<string, any>; old: Record<string, any> }) => {
        const table = DB_TABLE_TO_TS[p.table];
        if (!table) return;
        if (p.eventType === 'DELETE') {
          if (p.old?.id) listener({ table, type: 'delete', id: p.old.id });
          return;
        }
        if (p.new?.id) listener({ table, type: 'upsert', row: fromRow(p.new) });
      };
      const realtime = client.realtime as { setAuth?: (token: string) => Promise<void> | void };
      let stopped = false;
      let channel: ReturnType<SupabaseClient['channel']> | null = null;
      let retry = 0;
      const start = () => {
        if (stopped) return;
        if (channel) void client.removeChannel(channel);
        channel = client.channel('adv-office-' + uid());
        for (const name of TABLES) {
          channel.on('postgres_changes', { event: '*', schema: 'public', table: TABLE_DB[name], filter: orgId ? `org_id=eq.${orgId}` : undefined }, onChange);
        }
        void client.auth.getSession().then(({ data }) => {
          const token = data.session?.access_token;
          if (token && realtime.setAuth) return realtime.setAuth(token);
        }).finally(() => {
          if (stopped || !channel) return;
          channel.subscribe((status) => {
            if (stopped) return;
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              retry = globalThis.setTimeout(start, 4000) as unknown as number;
            }
          });
        });
      };
      start();
      return () => {
        stopped = true;
        if (retry) globalThis.clearTimeout(retry);
        if (channel) void client.removeChannel(channel);
      };
    },
    async uploadFile(input: UploadInput) {
      if (!input.blob) throw new Error('Ficheiro inválido.');
      const safe = input.name.replace(/[^\w.\-]+/g, '_');
      const storagePath = `${orgId}/${uid()}-${safe}`;
      const { error } = await client.storage.from(bucket).upload(storagePath, input.blob, { contentType: input.mimeType });
      if (error) throw new Error(explain(error.message));
      return { storagePath };
    },
    async getDownloadUrl(path) {
      const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 60);
      if (error || !data) throw new Error(explain(error?.message ?? 'Não foi possível gerar o link.'));
      return data.signedUrl;
    },
  };
}
