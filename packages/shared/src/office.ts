import { clean } from '@noble/ciphers/utils.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import type { Database, Member } from './types';

const ORG = 'org-demo';

/**
 * Verificador da palavra-passe da equipa. O texto nunca é guardado:
 * só o sal e o resultado de PBKDF2-SHA-256 (600 000 voltas).
 */
const PASS_SALT = 'Uos7rJL9+IvcjmHqfy8w0Q==';
const PASS_HASH = '2j2rc0nmT+32z+1RcM7mwqZeNGfb+PY92WOomZjwX3A=';
const PASS_ITER = 600_000;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function unb64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error('Verificador inválido.');
  const index = new Map([...B64].map((ch, i) => [ch, i]));
  const pad = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((value.length / 4) * 3 - pad);
  let p = 0;
  for (let i = 0; i < value.length; i += 4) {
    const n0 = index.get(value[i]!);
    const n1 = index.get(value[i + 1]!);
    const n2 = value[i + 2] === '=' ? 0 : index.get(value[i + 2]!);
    const n3 = value[i + 3] === '=' ? 0 : index.get(value[i + 3]!);
    if (n0 === undefined || n1 === undefined || n2 === undefined || n3 === undefined) throw new Error('Verificador inválido.');
    const n = (n0 << 18) | (n1 << 12) | (n2 << 6) | n3;
    out[p++] = (n >> 16) & 255;
    if (p < out.length) out[p++] = (n >> 8) & 255;
    if (p < out.length) out[p++] = n & 255;
  }
  return out;
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

function utf8(value: string): Uint8Array {
  const Enc = (globalThis as { TextEncoder?: new () => { encode(input: string): Uint8Array } }).TextEncoder;
  if (!Enc) throw new Error('Este aparelho não consegue verificar a palavra-passe.');
  return new Enc().encode(value);
}

interface OfficePerson {
  id: string;
  name: string;
  email: string;
  role: Member['role'];
  phone: string;
  passSalt?: string;
  passHash?: string;
  keySalt?: string;
  keyIv?: string;
  keyCt?: string;
  publicKey?: string;
}

/** Confirma a palavra-passe desta conta, sem a comparar com um texto guardado. */
export async function officePasswordOk(email: string, password: string): Promise<boolean> {
  const person = OFFICE.find((m) => m.email.toLowerCase() === email.trim().toLowerCase());
  if (!person) return false;
  const expected = unb64(person.passHash ?? PASS_HASH);
  const got = await pbkdf2Async(sha256, utf8(password), unb64(person.passSalt ?? PASS_SALT), { c: PASS_ITER, dkLen: 32, asyncTick: 12 });
  try {
    return same(got, expected);
  } finally {
    clean(got);
  }
}

/** As únicas contas do escritório. Sem palavra-passe. */
const OFFICE: OfficePerson[] = [
  { id: 'm1', name: 'Administrador', email: 'siddiquerego08@gmail.com', role: 'administrador', phone: '+258 84 596 1528' },
  { id: 'm2', name: 'Helton Ernesto Mapangane', email: 'hmapangane@gmail.com', role: 'advogado', phone: '+258 84 574 4457' },
  { id: 'm3', name: 'Eanes Noé Marimbique', email: 'eanesmarimbique990@gmail.com', role: 'advogado', phone: '+258 86 360 9776' },
  { id: 'm4', name: 'Crimildo Frederico Manhenguele', email: 'crimildofrederico07@gmail.com', role: 'advogado', phone: '+258 84 249 0577' },
  { id: 'm5', name: 'Ivan Manuel Quino', email: 'ivanquinopaula@gmail.com', role: 'advogado', phone: '+258 85 285 9301' },
  { id: 'm6', name: 'Antonieto Clemente', email: 'marvellcley325@gmail.com', role: 'advogado', phone: '+258 84 677 4981' },
  {
    id: 'm7', name: 'Moreira Rêgo - Administrador', email: 'moreira.regolu@gmail.com', role: 'administrador', phone: '+258 84 790 0097',
    passSalt: 'PVgdbh4O+ARMp7dTCJRmlg==', passHash: 'pHwnN8IlmmhIAUNgiPI9BqOQ0ClM6vR9+sG9kNjwC3I=',
    keySalt: 'ozouWBNYAzGY3BAKB8W+CA==', keyIv: 'Olk7brKi4U8xrZy5',
    keyCt: 'R4Jxh81bY2gewwO8APJ4U6mLb1lzGmtqpDBWdjRSWBHngNJK+PYjB+o6562CbYNK',
    publicKey: 'A9yuITnvB5jNQrm/nVAZPbkEONTvPCnFt/wgh5KwyNeh',
  },
];

export function officeGrants(): { id: string; publicKey: string }[] {
  return OFFICE.filter((m) => m.publicKey).map((m) => ({ id: m.id, publicKey: m.publicKey! }));
}

export function memberKeyPack(email: string): { id: string; salt: string; iv: string; ct: string } | null {
  const person = OFFICE.find((m) => m.email.toLowerCase() === email.trim().toLowerCase());
  if (!person?.keySalt || !person.keyIv || !person.keyCt) return null;
  return { id: person.id, salt: person.keySalt, iv: person.keyIv, ct: person.keyCt };
}

export const OFFICE_ACCOUNTS: { name: string; email: string }[] = OFFICE.map(({ name, email }) => ({ name, email }));

const OFFICE_EMAILS = new Set(OFFICE.map((m) => m.email.toLowerCase()));
const OFFICE_IDS = new Set(OFFICE.map((m) => m.id));

export function isOfficeEmail(email: string): boolean {
  return OFFICE_EMAILS.has(email.trim().toLowerCase());
}

export function officeMembers(now: string): Member[] {
  return OFFICE.map((m) => ({
    id: m.id,
    orgId: ORG,
    createdAt: now,
    updatedAt: now,
    name: m.name,
    email: m.email,
    role: m.role,
    phone: m.phone,
    status: 'Ativo',
  }));
}

function keep(id: string | undefined): string | undefined {
  if (!id) return id;
  return OFFICE_IDS.has(id) ? id : 'm1';
}

/** Garante que só estas contas existem e que processos antigos continuam ligados a alguém da equipa. */
export function enforceOfficeTeam(db: Database): boolean {
  const emails = new Set(db.members.map((m) => m.email.toLowerCase()));
  const aligned = db.members.length === OFFICE.length
    && OFFICE.every((m) => emails.has(m.email.toLowerCase()))
    && db.members.every((m) => OFFICE_EMAILS.has(m.email.toLowerCase()));
  let changed = false;
  if (!aligned) {
    const now = new Date().toISOString();
    const previous = new Map(db.members.map((m) => [m.email.toLowerCase(), m]));
    db.members = officeMembers(now).map((spec) => {
      const prev = previous.get(spec.email.toLowerCase());
      if (!prev) return spec;
      return {
        ...spec,
        createdAt: prev.createdAt,
        professionalId: prev.professionalId,
        avatarUrl: prev.avatarUrl,
      };
    });
    changed = true;
  }
  const fix = <T extends { id?: string }>(row: T, key: keyof T) => {
    const value = row[key] as unknown as string | undefined;
    const next = keep(value);
    if (next !== value) {
      (row as Record<string, unknown>)[key as string] = next;
      changed = true;
    }
  };
  for (const row of db.cases) {
    const next = [...new Set(row.lawyerIds.map((id) => keep(id) ?? 'm1'))];
    if (next.length !== row.lawyerIds.length || next.some((id, i) => id !== row.lawyerIds[i])) {
      row.lawyerIds = next;
      changed = true;
    }
  }
  for (const row of db.caseEvents) fix(row, 'authorId');
  for (const row of db.tasks) fix(row, 'assigneeId');
  for (const row of db.events) fix(row, 'assigneeId');
  for (const row of db.documents) fix(row, 'uploadedBy');
  for (const row of db.transactions) fix(row, 'memberId');
  for (const row of db.provisionMoves) fix(row, 'authorId');
  for (const row of db.activity) fix(row, 'authorId');
  return changed;
}
