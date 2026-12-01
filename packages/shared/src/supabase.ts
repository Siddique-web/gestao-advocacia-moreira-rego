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
const fromRow = (r: Record<string, any>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [toCamel(k), v === null ? undefined : v]));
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
      if (error || !data.user) throw new Error('E-mail ou palavra-passe inválidos.');
      return memberFor(data.user.id);
    },
    async signOut() { await client.auth.signOut(); },
    async loadAll() {
      const db: any = emptyDb();
      await Promise.all(TABLES.map(async (t) => {
        const { data, error } = await client.from(TABLE_DB[t]).select('*');
        if (error) {
          if (t === 'activity' || t === 'provisionMoves') { db[t] = []; return; }
          throw new Error(`Falha ao carregar ${t}: ${error.message}`);
        }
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
      if (error) throw new Error(error.message);
      return fromRow(data) as Row<K>;
    },
    async remove(table, id) {
      const { error } = await client.from(TABLE_DB[table]).delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    subscribe(listener) {
      const ch = client
        .channel('adv-realtime-' + uid())
        .on('postgres_changes', { event: '*', schema: 'public' }, (p: any) => {
          const table = DB_TABLE_TO_TS[p.table];
          if (!table) return;
          if (p.eventType === 'DELETE') listener({ table, type: 'delete', id: p.old.id });
          else listener({ table, type: 'upsert', row: fromRow(p.new) });
        })
        .subscribe();
      return () => { void client.removeChannel(ch); };
    },
    async uploadFile(input: UploadInput) {
      if (!input.blob) throw new Error('Ficheiro inválido.');
      const safe = input.name.replace(/[^\w.\-]+/g, '_');
      const storagePath = `${orgId}/${uid()}-${safe}`;
      const { error } = await client.storage.from(bucket).upload(storagePath, input.blob, { contentType: input.mimeType });
      if (error) throw new Error(error.message);
      return { storagePath };
    },
    async getDownloadUrl(path) {
      const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 60);
      if (error || !data) throw new Error(error?.message ?? 'Não foi possível gerar o link.');
      return data.signedUrl;
    },
  };
}
