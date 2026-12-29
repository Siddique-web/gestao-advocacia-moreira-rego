import type {
  Activity, Database, Member, Row, TableName, DocCategory, TaskStatus, Invoice,
} from './types';
import { emptyDb } from './types';
import type { Change, DataProvider, UploadInput } from './provider';
import { can, TABLE_RESOURCE, type Action, type Resource } from './rbac';
import { formatDateTime, formatMZN, todayISO } from './format';

function withCurrentArea(data: Database): Database {
  return {
    ...data,
    cases: data.cases.map((c) => ((c.area as string) === 'Disciplinar' ? { ...c, area: 'Transgressão' } : c)),
  };
}

export interface AppState {
  status: 'loading' | 'signedOut' | 'ready';
  session: Member | null;
  data: Database;
  error: string | null;
}

/** Store framework-agnóstico (subscribe/getState) — consumido por React (Web) e React Native via hooks. */
export class AppStore {
  private state: AppState = { status: 'loading', session: null, data: emptyDb(), error: null };
  private listeners = new Set<() => void>();
  private unsubscribeRealtime?: () => void;
  private rev = 0;

  constructor(readonly provider: DataProvider) {}

  getState = () => this.state;
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  };
  private set(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private opening?: Promise<void>;

  init() {
    if (!this.opening) this.opening = this.open();
    return this.opening;
  }

  private async open() {
    try {
      const m = await this.provider.getSession();
      if (this.state.status === 'ready') return;
      if (m) await this.bootstrap(m);
      else this.set({ status: 'signedOut' });
    } catch (e: any) {
      if (this.state.status === 'ready') return;
      this.set({ status: 'signedOut', error: e?.message ?? String(e) });
    }
  }

  private async bootstrap(member: Member) {
    const data = withCurrentArea(await this.provider.loadAll());
    this.unsubscribeRealtime?.();
    this.set({ session: member, data, status: 'ready', error: null });
    this.unsubscribeRealtime = this.provider.subscribe((c) => this.apply(c));
  }

  async signIn(email: string, password: string) {
    const m = await this.provider.signIn(email, password);
    await this.bootstrap(m);
  }
  async signOut() {
    this.unsubscribeRealtime?.();
    await this.provider.signOut();
    this.set({ session: null, data: emptyDb(), status: 'signedOut' });
  }

  /** Volta a ler a nuvem para todas as contas verem o que outra pessoa acabou de gravar. */
  async refresh() {
    if (this.state.status !== 'ready' || !this.state.session) return;
    const started = this.rev;
    const data = withCurrentArea(await this.provider.loadAll());
    if (this.state.status !== 'ready' || this.rev !== started) return;
    this.set({ data });
  }

  /** Aplica uma alteração (local ou vinda do tempo real) — idempotente. */
  apply(c: Change) {
    const data: any = { ...this.state.data };
    let list: any[] = [...data[c.table]];
    if (c.type === 'delete') list = list.filter((r) => r.id !== c.id);
    else {
      const row = c.table === 'cases' && (c.row.area as string) === 'Disciplinar' ? { ...c.row, area: 'Transgressão' } : c.row;
      const i = list.findIndex((r) => r.id === row.id);
      if (i >= 0) list[i] = row; else list.push(row);
    }
    data[c.table] = list;
    let session = this.state.session;
    if (c.table === 'members' && c.type === 'upsert' && session && c.row.id === session.id) session = c.row;
    this.rev += 1;
    this.set({ data, session });
  }

  get role() { return this.state.session?.role; }

  private assert(resource: Resource, action: Action) {
    if (!can(this.role, resource, action)) throw new Error('Sem permissão para executar esta ação.');
  }

  async save<K extends TableName>(table: K, row: Partial<Row<K>>): Promise<Row<K>> {
    const list = this.state.data[table] as any[];
    const existing = row.id ? list.find((r) => r.id === row.id) : undefined;
    this.assert(TABLE_RESOURCE[table], existing ? 'update' : 'create');
    const saved = await this.provider.upsert(table, row);
    this.apply({ table, type: 'upsert', row: saved });
    if (table === 'cases' && existing && existing.status !== (saved as any).status) {
      const who = this.state.session?.name ?? 'utilizador';
      await this.save('caseEvents', {
        caseId: saved.id, date: todayISO(), title: `Estado alterado para "${(saved as any).status}"`,
        description: `${who} · ${formatDateTime(new Date().toISOString())}`,
        authorId: this.state.session?.id,
      } as any);
    }
    await this.recordChange(table, existing, saved);
    return saved;
  }

  /** Guarda quem alterou o quê, com o detalhe, para o sino de toda a equipa. */
  private async recordChange(table: TableName, existing: any, saved: any, removed = false) {
    if (table === 'activity') return;
    const title = String(saved?.title || saved?.number || saved?.name || saved?.description || saved?.kind || 'Registo');
    let field = 'acao';
    let from: string | undefined;
    let to = removed ? 'Eliminado' : existing ? 'Actualizado' : 'Criado';
    if (!removed && table === 'tasks' && (!existing || existing.status !== saved.status)) {
      field = 'estado'; from = existing?.status; to = saved.status;
    } else if (!removed && table === 'cases' && (!existing || existing.status !== saved.status)) {
      field = 'estado'; from = existing?.status; to = saved.status;
    } else if (!removed && table === 'invoices' && existing && existing.status !== saved.status) {
      field = 'estado'; from = existing.status; to = saved.status;
    } else if (!removed && table === 'events' && existing && existing.done !== saved.done) {
      field = 'estado';
      from = existing.done ? 'Cumprido' : 'Por cumprir';
      to = saved.done ? 'Cumprido' : 'Por cumprir';
    } else if (!removed && table === 'invoices' && !existing) {
      to = `Criada · ${formatMZN(Number(saved.amount) || 0)}`;
    } else if (!removed && table === 'documents' && !existing) {
      to = 'Documento carregado';
    }
    const entry: Partial<Activity> = {
      entity: table as Activity['entity'], entityId: saved.id, title, field,
      from, to, authorId: this.state.session?.id, at: new Date().toISOString(),
    };
    try {
      const row = await this.provider.upsert('activity', entry);
      this.apply({ table: 'activity', type: 'upsert', row });
    } catch { /* a nuvem pode ainda não aceitar este tipo; o registo principal já ficou gravado */ }
  }

  async remove(table: TableName, id: string) {
    this.assert(TABLE_RESOURCE[table], 'delete');
    const existing = (this.state.data[table] as any[]).find((r) => r.id === id);
    await this.provider.remove(table, id);
    this.apply({ table, type: 'delete', id });
    if (existing) await this.recordChange(table, existing, existing, true);
  }

  moveTask(id: string, status: TaskStatus) {
    return this.save('tasks', { id, status });
  }

  /** Marca fatura como paga e regista a receita correspondente. */
  async markInvoicePaid(invoice: Invoice) {
    this.assert('finance', 'update');
    if (invoice.status === 'Pago') return;
    if (this.state.data.transactions.some((t) => t.invoiceId === invoice.id)) {
      await this.save('invoices', { id: invoice.id, status: 'Pago', paidAt: invoice.paidAt ?? todayISO() });
      return;
    }
    const c = invoice.caseId ? this.state.data.cases.find((x) => x.id === invoice.caseId) : undefined;
    await this.save('invoices', { id: invoice.id, status: 'Pago', paidAt: todayISO() });
    await this.save('transactions', {
      type: 'receita', description: `Fatura ${invoice.number}`, category: 'Honorários',
      amount: invoice.amount, date: todayISO(), invoiceId: invoice.id, clientId: invoice.clientId,
      caseId: invoice.caseId, memberId: c?.lawyerIds[0],
    });
  }

  async uploadDocument(
    input: UploadInput,
    meta: { category: DocCategory; clientId?: string; caseId?: string },
  ) {
    this.assert('documents', 'create');
    const { storagePath } = await this.provider.uploadFile(input);
    const prev = this.state.data.documents.filter(
      (d) => d.name === input.name && d.caseId === meta.caseId && d.clientId === meta.clientId,
    );
    return this.save('documents', {
      name: input.name, category: meta.category, clientId: meta.clientId, caseId: meta.caseId,
      storagePath, mimeType: input.mimeType, size: input.size,
      version: prev.reduce((m, d) => Math.max(m, d.version), 0) + 1,
      uploadedBy: this.state.session?.id,
    });
  }

  async updateOwnProfile(patch: Partial<Pick<Member, 'name' | 'avatarUrl' | 'phone' | 'professionalId' | 'alertDays' | 'alertSound'>>) {
    const me = this.state.session;
    if (!me) throw new Error('Sessão inválida.');
    const saved = await this.provider.upsert('members', { id: me.id, ...patch });
    this.apply({ table: 'members', type: 'upsert', row: saved });
    if (patch.name || patch.phone || patch.professionalId || patch.avatarUrl) {
      await this.recordChange('members', me, saved);
    }
  }

  getDownloadUrl(path: string) { return this.provider.getDownloadUrl(path); }
}
