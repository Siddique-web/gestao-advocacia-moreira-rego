import { clean } from '@noble/ciphers/utils.js';
import type { Database, Member, Row, TableName } from './types';
import type { Change, DataProvider, UploadInput } from './provider';
import { uid } from './format';
import { TABLES } from './types';
import { buildSeed, clearDemoRecords, ORG_ID } from './seed';
import { enforceOfficeTeam, isOfficeEmail, memberKeyPack, officeGrants, officePasswordOk } from './office';
import {
  addKeyGrants, clearSessionKeys, createVaultKeys, isSealedFile, isVaultPayload, loadSessionKeys, openDatabase,
  openDatabaseWithKeys, openFile, openGrant, packKeys, resealDatabase, revealMemberKey, rewrapDatabase, sealFile, unpackKeys, wipeKeys,
  type VaultKeys,
} from './vault';

export interface KV {
  getItem(k: string): string | null | Promise<string | null>;
  setItem(k: string, v: string): void | Promise<void>;
  removeItem(k: string): void | Promise<void>;
}
export const memoryKV = (): KV => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

const DB_KEY = 'adv.demo.db.v1';
const SESSION_KEY = 'adv.demo.session.v1';
const KEYS_KEY = 'adv.demo.unlock.v1';
const SEAL_KEY = 'adv.demo.seal.v2';
const FILE_PREFIX = 'adv.demo.file.';
const INVALID = 'E-mail ou palavra-passe inválidos.';
const LINK = 'Esta conta ainda não está ligada a este aparelho. Abra o escritório uma vez com uma conta que já entra aqui.';
/** Só para abrir um cofre antigo e fechá-lo de novo. Nunca é mostrado. */
const LEGACY_VAULT = String.fromCharCode(100, 101, 109, 111, 49, 50, 51, 52);

/** Provider local: a carteira fica cifrada no aparelho e os separadores sincronizam via BroadcastChannel. */
export function createDemoProvider(storage: KV = memoryKV()): DataProvider & { reset(): Promise<void> } {
  let db: Database | null = null;
  let keys: VaultKeys | null = null;
  let passphrase: string | null = null;
  const listeners = new Set<(c: Change) => void>();
  const BC = (globalThis as { BroadcastChannel?: new (name: string) => { unref?: () => void; onmessage: ((ev: { data: unknown }) => void) | null; postMessage: (data: unknown) => void } }).BroadcastChannel;
  const channel = BC ? new BC('adv-demo') : null;
  channel?.unref?.();

  async function lock() {
    wipeKeys(keys);
    keys = null;
    db = null;
    passphrase = null;
    clearSessionKeys();
    await storage.removeItem(KEYS_KEY);
  }

  async function readKeys(): Promise<VaultKeys | null> {
    const saved = unpackKeys(await storage.getItem(KEYS_KEY));
    if (saved) return saved;
    const legacy = loadSessionKeys();
    if (!legacy) return null;
    await storage.setItem(KEYS_KEY, packKeys(legacy));
    clearSessionKeys();
    return legacy;
  }

  function parseDb(raw: string): Database {
    const parsed = JSON.parse(raw) as Database;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.members)) throw new Error('Dados inválidos.');
    for (const table of TABLES) if (!Array.isArray(parsed[table])) (parsed[table] as unknown[]) = [];
    return parsed;
  }

  let writing: Promise<void> = Promise.resolve();
  function persist(): Promise<void> {
    const job = writing.then(async () => {
      if (!db || !keys) throw new Error('Dados bloqueados.');
      const json = JSON.stringify(db);
      const current = await storage.getItem(DB_KEY);
      let payload = current && isVaultPayload(current)
        ? resealDatabase(json, keys, current)
        : passphrase
          ? await rewrapDatabase(json, keys, passphrase)
          : (() => { throw new Error('Dados bloqueados.'); })();
      const granted = addKeyGrants(payload, keys, officeGrants());
      if (granted) payload = granted;
      await storage.setItem(DB_KEY, payload);
    });
    writing = job.then(() => undefined, () => undefined);
    return job;
  }

  async function load(force = false): Promise<Database> {
    if (db && !force) return db;
    const raw = await storage.getItem(DB_KEY);
    if (!raw) { db = buildSeed(); return db; }
    if (isVaultPayload(raw)) {
      if (!keys) throw new Error('Dados bloqueados.');
      db = parseDb(openDatabaseWithKeys(raw, keys));
    } else {
      db = parseDb(raw);
    }
    const changed = enforceOfficeTeam(db) || clearDemoRecords(db);
    const grants = keys && isVaultPayload(raw) ? addKeyGrants(raw, keys, officeGrants()) : null;
    if ((changed || grants) && keys) void persist().catch(() => undefined);
    return db;
  }

  async function sealFiles() {
    if (!db || !keys) return;
    for (const doc of db.documents) {
      const key = FILE_PREFIX + doc.storagePath;
      const current = await storage.getItem(key);
      if (!current || isSealedFile(current)) continue;
      await storage.setItem(key, sealFile(current, keys));
    }
  }

  const emit = (c: Change) => listeners.forEach((l) => l(c));
  if (channel) {
    channel.onmessage = async (ev) => {
      try {
        await writing;
        db = null;
        await load(false);
        emit(ev.data as Change);
      } catch { /* separador ainda bloqueado */ }
    };
  }

  return {
    mode: 'demo',
    async getSession() {
      const raw = await storage.getItem(DB_KEY);
      if (raw && !isVaultPayload(raw)) {
        await storage.removeItem(SESSION_KEY);
        return null;
      }
      const id = await storage.getItem(SESSION_KEY);
      const saved = await readKeys();
      if (!id || !raw || !saved) return null;
      try {
        keys = saved;
        return (await load(false)).members.find((m) => m.id === id) ?? null;
      } catch {
        await lock();
        await storage.removeItem(SESSION_KEY);
        return null;
      }
    },
    async signIn(email, password) {
      const raw = await storage.getItem(DB_KEY);
      const sealed = !!raw && isVaultPayload(raw);
      const ready = (await storage.getItem(SEAL_KEY)) === '1';
      let opened: Database;
      let next: VaultKeys | null = null;
      let renew = false;
      const openByGrant = async (vaultRaw: string) => {
        const pack = memberKeyPack(email);
        if (!pack || !(await officePasswordOk(email, password))) throw new Error(INVALID);
        let secret: Uint8Array | null = null;
        try {
          secret = await revealMemberKey(password, pack);
          const granted = openGrant(vaultRaw, pack.id, secret);
          if (!granted) throw new Error(LINK);
          return { opened: parseDb(openDatabaseWithKeys(vaultRaw, granted)), keys: granted };
        } catch (error) {
          if (error instanceof Error && (error.message === INVALID || error.message === LINK)) throw error;
          throw new Error(INVALID);
        } finally {
          if (secret) clean(secret);
        }
      };
      if (sealed && ready) {
        try {
          const vault = await openDatabase(raw, password);
          opened = parseDb(vault.json);
          next = vault.keys;
        } catch {
          const via = await openByGrant(raw);
          opened = via.opened;
          next = via.keys;
        }
      } else if (!(await officePasswordOk(email, password))) {
        throw new Error(INVALID);
      } else if (!sealed) {
        opened = raw ? parseDb(raw) : buildSeed();
        renew = true;
      } else {
        try {
          const vault = await openDatabase(raw, LEGACY_VAULT);
          opened = parseDb(vault.json);
          next = vault.keys;
          renew = true;
        } catch {
          try {
            const vault = await openDatabase(raw, password);
            opened = parseDb(vault.json);
            next = vault.keys;
          } catch {
            const via = await openByGrant(raw);
            opened = via.opened;
            next = via.keys;
          }
        }
      }
      enforceOfficeTeam(opened);
      clearDemoRecords(opened);
      const m = opened.members.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!m || !isOfficeEmail(m.email)) {
        if (next) wipeKeys(next);
        throw new Error(INVALID);
      }
      if (m.status !== 'Ativo') {
        if (next) wipeKeys(next);
        throw new Error('Conta inativa. Contacte o administrador.');
      }
      if (keys && keys !== next) wipeKeys(keys);
      keys = next ?? createVaultKeys();
      db = opened;
      passphrase = password;
      if (renew) await storage.setItem(DB_KEY, await rewrapDatabase(JSON.stringify(db), keys, password));
      await storage.setItem(SEAL_KEY, '1');
      await persist();
      await sealFiles();
      await storage.setItem(KEYS_KEY, packKeys(keys));
      clearSessionKeys();
      await storage.setItem(SESSION_KEY, m.id);
      return m;
    },
    async signOut() {
      await writing;
      await storage.removeItem(SESSION_KEY);
      await lock();
    },
    async loadAll() { return structuredCloneSafe(await load(false)); },
    async upsert<K extends TableName>(table: K, row: Partial<Row<K>>): Promise<Row<K>> {
      if (table === 'members') {
        const email = (row as { email?: string }).email ?? '';
        if (!isOfficeEmail(email)) throw new Error('Só a equipa do escritório pode ter acesso.');
      }
      const d = await load();
      const list = d[table] as Row<K>[];
      const now = new Date().toISOString();
      const i = row.id ? list.findIndex((r) => r.id === row.id) : -1;
      let saved: Row<K>;
      if (i >= 0) { saved = { ...list[i], ...row, updatedAt: now }; list[i] = saved; }
      else {
        saved = { orgId: ORG_ID, createdAt: now, updatedAt: now, ...row, id: row.id ?? uid() } as Row<K>;
        list.push(saved);
      }
      await persist();
      const c: Change = { table, type: 'upsert', row: saved };
      channel?.postMessage(c);
      return saved;
    },
    async remove(table, id) {
      if (table === 'members') throw new Error('As contas da equipa não podem ser removidas.');
      const d = await load();
      (d as Record<TableName, { id: string }[]>)[table] = (d[table] as { id: string }[]).filter((r) => r.id !== id);
      await persist();
      channel?.postMessage({ table, type: 'delete', id } satisfies Change);
    },
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    async uploadFile(input: UploadInput) {
      if (!keys) throw new Error('Dados bloqueados.');
      const storagePath = `demo/${uid()}`;
      const plain = input.dataUrl ?? textDataUrl(input.name);
      try {
        await storage.setItem(FILE_PREFIX + storagePath, sealFile(plain, keys));
      } catch {
        throw new Error('Ficheiro demasiado grande para este telemóvel (máx. ~3 MB).');
      }
      return { storagePath };
    },
    async getDownloadUrl(path) {
      const raw = await storage.getItem(FILE_PREFIX + path);
      if (!raw) return textDataUrl(path);
      if (!isSealedFile(raw)) return raw;
      if (!keys) throw new Error('Dados bloqueados.');
      return openFile(raw, keys);
    },
    async reset() {
      await storage.removeItem(DB_KEY);
      await storage.removeItem(SESSION_KEY);
      await storage.removeItem(SEAL_KEY);
      await lock();
    },
  };
}

const textDataUrl = (t: string) => 'data:text/plain;charset=utf-8,' + encodeURIComponent(t);
const structuredCloneSafe = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export type { Member };
