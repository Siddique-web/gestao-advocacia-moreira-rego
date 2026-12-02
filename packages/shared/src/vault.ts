import { gcm } from '@noble/ciphers/aes.js';
import { clean, concatBytes, randomBytes } from '@noble/ciphers/utils.js';
import { p256 } from '@noble/curves/nist.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

/** Cifra dos dados gravados no aparelho. A chave nunca é escrita ao lado do texto. */
export const REST_CIPHER = 'AES-256-GCM';
export const REST_KDF = 'PBKDF2-SHA-256';
export const REST_ITERATIONS = 600_000;
export const REST_SIGNATURE = 'ECDSA P-256';

const SESSION_KEYS = 'adv.demo.keys.v1';

function utf8(value: string): Uint8Array {
  const Enc = (globalThis as { TextEncoder?: new () => { encode(input: string): Uint8Array } }).TextEncoder;
  if (!Enc) throw new Error('Este aparelho não consegue cifrar texto.');
  return new Enc().encode(value);
}
function text(bytes: Uint8Array): string {
  const Dec = (globalThis as { TextDecoder?: new () => { decode(input: Uint8Array): string } }).TextDecoder;
  if (!Dec) throw new Error('Este aparelho não consegue ler texto cifrado.');
  return new Dec().decode(bytes);
}

const AAD_WRAP = utf8('adv.wrap.v1');
const AAD_DB = utf8('adv.db.v1');
const AAD_FILE = utf8('adv.file.v1');
const AAD_GRANT = utf8('adv.grant.v1');
const AAD_MEMBER = utf8('adv.member-key.v1');
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export interface VaultKeys {
  dek: Uint8Array;
  signSecret: Uint8Array;
}

interface Box { iv: string; ct: string }
interface Grant { id: string; eph: string; iv: string; ct: string }
interface Envelope {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  wrap: Box;
  data: Box;
  sig: string;
  grants?: Grant[];
}
interface FileEnvelope {
  v: 1;
  kind: 'file';
  iv: string;
  ct: string;
  sig: string;
}

function b64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!
      + (i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '=')
      + (i + 2 < bytes.length ? B64[n & 63]! : '=');
  }
  return out;
}

function unb64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error('Bloco inválido.');
  const index = new Map([...B64].map((ch, i) => [ch, i]));
  const pad = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((value.length / 4) * 3 - pad);
  let p = 0;
  for (let i = 0; i < value.length; i += 4) {
    const n0 = index.get(value[i]!);
    const n1 = index.get(value[i + 1]!);
    const n2 = value[i + 2] === '=' ? 0 : index.get(value[i + 2]!);
    const n3 = value[i + 3] === '=' ? 0 : index.get(value[i + 3]!);
    if (n0 === undefined || n1 === undefined || n2 === undefined || n3 === undefined) throw new Error('Bloco inválido.');
    const n = (n0 << 18) | (n1 << 12) | (n2 << 6) | n3;
    out[p++] = (n >> 16) & 255;
    if (p < out.length) out[p++] = (n >> 8) & 255;
    if (p < out.length) out[p++] = n & 255;
  }
  return out;
}

function box(key: Uint8Array, plain: Uint8Array, aad: Uint8Array): Box {
  const iv = randomBytes(12);
  const ct = gcm(key, iv, aad).encrypt(plain);
  return { iv: b64(iv), ct: b64(ct) };
}

function unbox(key: Uint8Array, packed: Box, aad: Uint8Array): Uint8Array {
  const iv = unb64(packed.iv);
  const ct = unb64(packed.ct);
  if (iv.length !== 12 || ct.length < 16) throw new Error('Bloco inválido.');
  return gcm(key, iv, aad).decrypt(ct);
}

function sign(aad: Uint8Array, ct: Uint8Array, secret: Uint8Array): string {
  const sig = p256.sign(concatBytes(aad, ct), secret, { lowS: true, prehash: true });
  return b64(sig);
}

function verify(aad: Uint8Array, ct: Uint8Array, sig: string, secret: Uint8Array) {
  const raw = unb64(sig);
  const pub = p256.getPublicKey(secret);
  if (!p256.verify(raw, concatBytes(aad, ct), pub)) throw new Error('Assinatura inválida.');
}

export function createVaultKeys(): VaultKeys {
  return { dek: randomBytes(32), signSecret: p256.keygen().secretKey };
}

export function wipeKeys(keys: VaultKeys | null) {
  if (!keys) return;
  clean(keys.dek, keys.signSecret);
}

interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
function sessionStore(): SessionStore | null {
  const storage = (globalThis as { sessionStorage?: SessionStore }).sessionStorage;
  return storage ?? null;
}

export function packKeys(keys: VaultKeys): string {
  return JSON.stringify({ v: 1, dek: b64(keys.dek), sig: b64(keys.signSecret) });
}

export function unpackKeys(raw: string | null): VaultKeys | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { dek?: string; sig?: string };
    if (!parsed.dek || !parsed.sig) return null;
    const dek = unb64(parsed.dek);
    const signSecret = unb64(parsed.sig);
    if (dek.length !== 32 || signSecret.length !== 32) return null;
    return { dek, signSecret };
  } catch {
    return null;
  }
}

export function saveSessionKeys(keys: VaultKeys) {
  sessionStore()?.setItem(SESSION_KEYS, packKeys(keys));
}

export function loadSessionKeys(): VaultKeys | null {
  return unpackKeys(sessionStore()?.getItem(SESSION_KEYS) ?? null);
}

export function clearSessionKeys() {
  sessionStore()?.removeItem(SESSION_KEYS);
}

function envelope(raw: string): Envelope {
  const parsed = JSON.parse(raw) as Envelope;
  if (parsed?.v !== 1 || parsed.kdf !== 'PBKDF2-SHA256' || parsed.iter < 100_000 || parsed.iter > 2_000_000) {
    throw new Error('Cofre inválido.');
  }
  return parsed;
}

export function isVaultPayload(raw: string): boolean {
  if (!raw.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<Envelope>;
    return parsed.v === 1 && parsed.kdf === 'PBKDF2-SHA256' && !!parsed.wrap && !!parsed.data && !!parsed.sig;
  } catch {
    return false;
  }
}

export function isSealedFile(raw: string): boolean {
  if (!raw.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<FileEnvelope>;
    return parsed.v === 1 && parsed.kind === 'file' && !!parsed.ct && !!parsed.sig;
  } catch {
    return false;
  }
}

async function wrapKeys(password: string, keys: VaultKeys, salt = randomBytes(16)) {
  const kek = await pbkdf2Async(sha256, password, salt, { c: REST_ITERATIONS, dkLen: 32, asyncTick: 12 });
  try {
    return { salt, wrap: box(kek, concatBytes(keys.dek, keys.signSecret), AAD_WRAP) };
  } finally {
    clean(kek);
  }
}

function unwrapKeys(kek: Uint8Array, packed: Box): VaultKeys {
  const raw = unbox(kek, packed, AAD_WRAP);
  if (raw.length !== 64) throw new Error('Cofre inválido.');
  const keys = { dek: raw.slice(0, 32), signSecret: raw.slice(32) };
  clean(raw);
  return keys;
}

function sealedBody(json: string, keys: VaultKeys, salt: string, wrap: Box, iter: number, grants?: Grant[]): string {
  const data = box(keys.dek, utf8(json), AAD_DB);
  const body: Envelope = {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iter,
    salt,
    wrap,
    data,
    sig: sign(AAD_DB, unb64(data.ct), keys.signSecret),
    ...(grants?.length ? { grants } : {}),
  };
  return JSON.stringify(body);
}

export async function sealDatabase(json: string, password: string, keys: VaultKeys = createVaultKeys()) {
  const wrapped = await wrapKeys(password, keys);
  const payload = sealedBody(json, keys, b64(wrapped.salt), wrapped.wrap, REST_ITERATIONS);
  const opened = await openDatabase(payload, password);
  wipeKeys(opened.keys);
  if (opened.json !== json) throw new Error('Falha ao proteger os dados.');
  return { payload, keys };
}

/** Fecha o cofre com uma palavra-passe nova, mantendo as mesmas chaves dos ficheiros. */
export async function rewrapDatabase(json: string, keys: VaultKeys, password: string, previous?: string): Promise<string> {
  const wrapped = await wrapKeys(password, keys);
  const grants = previous && isVaultPayload(previous) ? envelope(previous).grants : undefined;
  return sealedBody(json, keys, b64(wrapped.salt), wrapped.wrap, REST_ITERATIONS, grants);
}

export function resealDatabase(json: string, keys: VaultKeys, previous: string): string {
  const prior = envelope(previous);
  return sealedBody(json, keys, prior.salt, prior.wrap, prior.iter, prior.grants);
}

export async function openDatabase(payload: string, password: string): Promise<{ json: string; keys: VaultKeys }> {
  const body = envelope(payload);
  const salt = unb64(body.salt);
  if (salt.length < 16) throw new Error('Cofre inválido.');
  const kek = await pbkdf2Async(sha256, password, salt, { c: body.iter, dkLen: 32, asyncTick: 12 });
  try {
    const keys = unwrapKeys(kek, body.wrap);
    try {
      return { json: reveal(body, keys), keys };
    } catch (error) {
      wipeKeys(keys);
      throw error;
    }
  } finally {
    clean(kek);
  }
}

export function openDatabaseWithKeys(payload: string, keys: VaultKeys): string {
  return reveal(envelope(payload), keys);
}

export interface MemberKeyBox { salt: string; iv: string; ct: string }

/** Guarda a chave de acesso de uma conta, fechada com a palavra-passe dela. */
export async function protectMemberKey(secret: Uint8Array, password: string): Promise<MemberKeyBox> {
  const salt = randomBytes(16);
  const kek = await pbkdf2Async(sha256, utf8(password), salt, { c: REST_ITERATIONS, dkLen: 32, asyncTick: 12 });
  try {
    const packed = box(kek, secret, AAD_MEMBER);
    return { salt: b64(salt), iv: packed.iv, ct: packed.ct };
  } finally {
    clean(kek);
  }
}

export async function revealMemberKey(password: string, packed: MemberKeyBox): Promise<Uint8Array> {
  const salt = unb64(packed.salt);
  if (salt.length < 16) throw new Error('Conta inválida.');
  const kek = await pbkdf2Async(sha256, utf8(password), salt, { c: REST_ITERATIONS, dkLen: 32, asyncTick: 12 });
  try {
    const secret = unbox(kek, { iv: packed.iv, ct: packed.ct }, AAD_MEMBER);
    if (secret.length !== 32) throw new Error('Conta inválida.');
    return secret;
  } finally {
    clean(kek);
  }
}

function grantBox(publicKey: Uint8Array, plain: Uint8Array): Grant {
  const eph = p256.keygen();
  const shared = p256.getSharedSecret(eph.secretKey, publicKey);
  const kek = sha256(shared);
  try {
    const packed = box(kek, plain, AAD_GRANT);
    return { id: '', eph: b64(eph.publicKey), iv: packed.iv, ct: packed.ct };
  } finally {
    clean(kek, eph.secretKey, shared);
  }
}

function grantUnbox(secretKey: Uint8Array, grant: Grant): Uint8Array {
  const shared = p256.getSharedSecret(secretKey, unb64(grant.eph));
  const kek = sha256(shared);
  try {
    return unbox(kek, { iv: grant.iv, ct: grant.ct }, AAD_GRANT);
  } finally {
    clean(kek, shared);
  }
}

/** Acrescenta o acesso das contas novas sem trocar a palavra-passe que já abre o cofre. */
export function addKeyGrants(payload: string, keys: VaultKeys, members: { id: string; publicKey: string }[]): string | null {
  if (!isVaultPayload(payload) || !members.length) return null;
  const body = envelope(payload);
  const have = new Set((body.grants ?? []).map((g) => g.id));
  const missing = members.filter((m) => m.publicKey && !have.has(m.id));
  if (!missing.length) return null;
  const plain = concatBytes(keys.dek, keys.signSecret);
  try {
    const grants = [...(body.grants ?? [])];
    for (const member of missing) {
      const packed = grantBox(unb64(member.publicKey), plain);
      grants.push({ ...packed, id: member.id });
    }
    return JSON.stringify({ ...body, grants });
  } finally {
    clean(plain);
  }
}

/** Abre o cofre com a chave da conta, quando a palavra-passe dela não é a que fechou os dados. */
export function openGrant(payload: string, id: string, secretKey: Uint8Array): VaultKeys | null {
  const body = envelope(payload);
  const grant = body.grants?.find((g) => g.id === id);
  if (!grant) return null;
  const raw = grantUnbox(secretKey, grant);
  if (raw.length !== 64) {
    clean(raw);
    throw new Error('Cofre inválido.');
  }
  const keys = { dek: raw.slice(0, 32), signSecret: raw.slice(32) };
  clean(raw);
  try {
    reveal(body, keys);
    return keys;
  } catch (error) {
    wipeKeys(keys);
    throw error;
  }
}

function reveal(body: Envelope, keys: VaultKeys): string {
  verify(AAD_DB, unb64(body.data.ct), body.sig, keys.signSecret);
  return text(unbox(keys.dek, body.data, AAD_DB));
}

export function sealFile(plain: string, keys: VaultKeys): string {
  const data = box(keys.dek, utf8(plain), AAD_FILE);
  const body: FileEnvelope = {
    v: 1,
    kind: 'file',
    iv: data.iv,
    ct: data.ct,
    sig: sign(AAD_FILE, unb64(data.ct), keys.signSecret),
  };
  return JSON.stringify(body);
}

export function openFile(payload: string, keys: VaultKeys): string {
  const body = JSON.parse(payload) as FileEnvelope;
  if (body?.v !== 1 || body.kind !== 'file') throw new Error('Ficheiro inválido.');
  verify(AAD_FILE, unb64(body.ct), body.sig, keys.signSecret);
  return text(unbox(keys.dek, { iv: body.iv, ct: body.ct }, AAD_FILE));
}
