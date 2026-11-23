import type { Database, Member, Row, TableName } from './types';

export type Change =
  | { table: TableName; type: 'upsert'; row: any }
  | { table: TableName; type: 'delete'; id: string };

export interface UploadInput {
  name: string;
  mimeType: string;
  size: number;
  /** Web: data URL (usado pelo modo demo) */
  dataUrl?: string;
  /** Web: File/Blob | Mobile: ArrayBuffer (usado pelo modo nuvem) */
  blob?: Blob | ArrayBuffer;
}

/** Contrato único de acesso a dados: modo demo (local) ou nuvem (Supabase). */
export interface DataProvider {
  readonly mode: 'demo' | 'cloud';
  getSession(): Promise<Member | null>;
  signIn(email: string, password: string): Promise<Member>;
  signOut(): Promise<void>;
  loadAll(): Promise<Database>;
  upsert<K extends TableName>(table: K, row: Partial<Row<K>>): Promise<Row<K>>;
  remove(table: TableName, id: string): Promise<void>;
  /** Subscrição em tempo real a alterações (de outros utilizadores/separadores). */
  subscribe(listener: (c: Change) => void): () => void;
  uploadFile(input: UploadInput): Promise<{ storagePath: string }>;
  getDownloadUrl(storagePath: string): Promise<string>;
}
