import type { Database } from './types';
import { officeMembers } from './office';

export const ORG_ID = 'org-demo';

/** Escritório profissional: só a equipa. Os processos reais entram pelo uso. */
export function buildSeed(): Database {
  const now = new Date().toISOString();
  return {
    members: officeMembers(now),
    clients: [],
    cases: [],
    caseEvents: [],
    tasks: [],
    events: [],
    documents: [],
    transactions: [],
    invoices: [],
    activity: [],
    provisionMoves: [],
  };
}

/** Registos de exemplo que já não fazem parte do escritório. */
const DEMO_IDS = new Set<string>([
  'c1', 'c2', 'c3', 'c4', 'c5', 'c6',
  'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8',
  'e1', 'e2', 'e3', 'e4', 'e5',
  't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9',
  'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9',
  'd1', 'd2', 'd3', 'd4',
  'i1', 'i2', 'i3', 'i4', 'i5',
  'pv1', 'pv2', 'pv3', 'pv4', 'pv5', 'pv6', 'pv7',
  'x-i1', 'x-i4', 'x-e1',
]);
for (let i = 0; i < 6; i++) for (const part of ['a', 'b', 'c']) DEMO_IDS.add(`x${i}${part}`);

/** Retira os clientes, processos e movimentos de exemplo, e o que estiver ligado a eles. */
export function clearDemoRecords(db: Database): boolean {
  const before = JSON.stringify(db);
  const removed = new Set<string>();
  const drop = (id: string) => { removed.add(id); return false; };
  const linked = (row: { id: string; clientId?: string; caseId?: string }) =>
    DEMO_IDS.has(row.id) || (!!row.clientId && removed.has(row.clientId)) || (!!row.caseId && removed.has(row.caseId));

  db.clients = db.clients.filter((row) => (DEMO_IDS.has(row.id) ? drop(row.id) : true));
  db.cases = db.cases.filter((row) => (linked(row) ? drop(row.id) : true));
  db.caseEvents = db.caseEvents.filter((row) => (DEMO_IDS.has(row.id) || removed.has(row.caseId) ? drop(row.id) : true));
  db.tasks = db.tasks.filter((row) => (linked(row) ? drop(row.id) : true));
  db.events = db.events.filter((row) => (linked(row) ? drop(row.id) : true));
  db.documents = db.documents.filter((row) => (linked(row) || row.storagePath.startsWith('demo/seed-') ? drop(row.id) : true));
  db.invoices = db.invoices.filter((row) => (linked(row) ? drop(row.id) : true));
  db.transactions = db.transactions.filter((row) => (linked(row) || (!!row.invoiceId && removed.has(row.invoiceId)) ? drop(row.id) : true));
  db.provisionMoves = db.provisionMoves.filter((row) => (linked(row) ? drop(row.id) : true));
  db.activity = db.activity.filter((row) => (DEMO_IDS.has(row.id) || removed.has(row.entityId) ? drop(row.id) : true));
  return JSON.stringify(db) !== before;
}
