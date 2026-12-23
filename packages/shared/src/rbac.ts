import type { Role, TableName } from './types';

export type Resource =
  | 'dashboard' | 'clients' | 'cases' | 'tasks' | 'calendar'
  | 'documents' | 'finance' | 'team' | 'reports' | 'provision';
export type Action = 'read' | 'create' | 'update' | 'delete';

const R: Action = 'read', C: Action = 'create', U: Action = 'update', D: Action = 'delete';
const ALL: Action[] = [R, C, U, D];

/** Matriz RBAC. Tem de espelhar public.has_perm() em supabase/schema.sql (a RLS é a barreira real). */
export const PERMISSIONS: Record<Role, Partial<Record<Resource, Action[]>>> = {
  administrador: {
    dashboard: ALL, clients: ALL, cases: ALL, tasks: ALL, calendar: ALL,
    documents: ALL, finance: ALL, team: ALL, reports: ALL, provision: ALL,
  },
  advogado: {
    dashboard: [R], clients: [R, C, U], cases: [R, C, U], tasks: ALL, calendar: ALL,
    documents: ALL, finance: [R, C, U], team: [R], reports: [R], provision: ALL,
  },
  estagiario: {
    dashboard: [R], clients: [R], cases: [R], tasks: [R, C, U], calendar: [R, C, U],
    documents: [R, C], team: [R], provision: [R, C, U],
  },
  administrativo: {
    dashboard: [R], clients: [R, C, U], cases: [R], tasks: [R, C, U], calendar: [R, C, U],
    documents: ALL, finance: [R, C, U], team: [R], reports: [R], provision: ALL,
  },
};

export const can = (role: Role | undefined | null, resource: Resource, action: Action = 'read'): boolean =>
  !!role && !!PERMISSIONS[role][resource]?.includes(action);

export const TABLE_RESOURCE: Record<TableName, Resource> = {
  members: 'team', clients: 'clients', cases: 'cases', caseEvents: 'cases', tasks: 'tasks',
  events: 'calendar', documents: 'documents', transactions: 'finance', invoices: 'finance', activity: 'dashboard',
  provisionMoves: 'provision',
};

export const ROLE_LABEL: Record<Role, string> = {
  administrador: 'Administrador', advogado: 'Advogado(a)', estagiario: 'Estagiário(a)', administrativo: 'Administrativo',
};
