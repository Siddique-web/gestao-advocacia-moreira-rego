import type { Database, Member, Row, TableName } from './types';
import type { Change, DataProvider, UploadInput } from './provider';
import { uid } from './format';
import { TABLES } from './types';
import { buildSeed, ORG_ID } from './seed';

export interface KV {
  getItem(k: string): string | null | Promise<string | null>;
  setItem(k: string, v: string): void | Promise<void>;
  removeItem(k: string): void | Promise<void>;
}
export const memoryKV = (): KV => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

export const DEMO_PASSWORD = 'demo1234';
const DB_KEY = 'adv.demo.db.v1';
const SESSION_KEY = 'adv.demo.session.v1';
const FILE_PREFIX = 'adv.demo.file.';

/** Provider local: persiste no storage (localStorage/AsyncStorage) e sincroniza separadores via BroadcastChannel. */
export function createDemoProvider(storage: KV = memoryKV()): DataProvider & { reset(): Promise<void> } {
  let db: Database | null = null;
  const listeners = new Set<(c: Change) => void>();
  const BC = (globalThis as any).BroadcastChannel as (new (name: string) => any) | undefined;
  const channel = BC ? new BC('adv-demo') : null;
  channel?.unref?.(); // Node: não manter o processo vivo (no browser não existe)

  const persist = async () => { await storage.setItem(DB_KEY, JSON.stringify(db)); };
  async function load(force = false): Promise<Database> {
    if (db && !force) return db;
    const raw = await storage.getItem(DB_KEY);
    db = raw ? (JSON.parse(raw) as Database) : buildSeed();
    for (const table of TABLES) if (!Array.isArray(db[table])) (db[table] as unknown[]) = [];
    if (!raw) await persist();
    return db;
  }
  const emit = (c: Change) => listeners.forEach((l) => l(c));

  if (channel) {
    channel.onmessage = async (ev: { data: unknown }) => {
      await load(true);
      emit(ev.data as Change);
    };
  }

  return {
    mode: 'demo',
    async getSession() {
      const id = await storage.getItem(SESSION_KEY);
      if (!id) return null;
      return (await load()).members.find((m) => m.id === id) ?? null;
    },
    async signIn(email, password) {
      const d = await load();
      const m = d.members.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!m || password !== DEMO_PASSWORD) throw new Error('E-mail ou palavra-passe inválidos.');
      if (m.status !== 'Ativo') throw new Error('Conta inativa. Contacte o administrador.');
      await storage.setItem(SESSION_KEY, m.id);
      return m;
    },
    async signOut() { await storage.removeItem(SESSION_KEY); },
    async loadAll() { return structuredCloneSafe(await load(true)); },
    async upsert<K extends TableName>(table: K, row: Partial<Row<K>>): Promise<Row<K>> {
      const d = await load();
      const list = d[table] as any[];
      const now = new Date().toISOString();
      const i = row.id ? list.findIndex((r) => r.id === row.id) : -1;
      let saved: any;
      if (i >= 0) { saved = { ...list[i], ...row, updatedAt: now }; list[i] = saved; }
      else { saved = { orgId: ORG_ID, createdAt: now, updatedAt: now, ...row, id: row.id ?? uid() }; list.push(saved); }
      await persist();
      const c: Change = { table, type: 'upsert', row: saved };
      channel?.postMessage(c);
      return saved;
    },
    async remove(table, id) {
      const d = await load();
      (d as any)[table] = (d[table] as any[]).filter((r) => r.id !== id);
      await persist();
      channel?.postMessage({ table, type: 'delete', id } satisfies Change);
    },
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    async uploadFile(input: UploadInput) {
      const storagePath = `demo/${uid()}`;
      try {
        await storage.setItem(FILE_PREFIX + storagePath, input.dataUrl ?? textDataUrl(`Documento de demonstração: ${input.name}`));
      } catch {
        throw new Error('Ficheiro demasiado grande para o modo demo (máx. ~3 MB). Na versão em nuvem não há esta limitação.');
      }
      return { storagePath };
    },
    async getDownloadUrl(path) {
      return (await storage.getItem(FILE_PREFIX + path)) ?? textDataUrl('Documento de demonstração (conteúdo de exemplo).');
    },
    async reset() {
      await storage.removeItem(DB_KEY);
      await storage.removeItem(SESSION_KEY);
      db = null;
    },
  };
}

const textDataUrl = (t: string) => 'data:text/plain;charset=utf-8,' + encodeURIComponent(t);
const structuredCloneSafe = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export type { Member };
