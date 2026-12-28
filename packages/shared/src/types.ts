// Tipos centrais partilhados entre Web (React) e Mobile (React Native).

export const ROLES = ['administrador', 'advogado', 'estagiario', 'administrativo'] as const;
export type Role = (typeof ROLES)[number];

export const CLIENT_TYPES = ['singular', 'coletiva'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const ACTIVE_STATUSES = ['Ativo', 'Inativo'] as const;
export type ActiveStatus = (typeof ACTIVE_STATUSES)[number];

export const AREAS = [
  'Cível', 'Laboral', 'Criminal', 'Comercial/Societário',
  'Fiscal/Tributário', 'Administrativo', 'Família', 'Disciplinar', 'Outras',
] as const;
export type Area = (typeof AREAS)[number];

export const CASE_STATUSES = ['Aberto', 'Em Andamento', 'Suspenso', 'Encerrado'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const TASK_STATUSES = ['Novo', 'Em Progresso', 'Concluído'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ['Baixa', 'Média', 'Alta', 'Urgente'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const EVENT_TYPES = ['Pronúncia', 'Prazo', 'Custo', 'Audiência', 'Reunião', 'Reação'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const DOC_CATEGORIES = ['Contratos', 'Petições', 'Procurações', 'Pareceres', 'Comprovativos', 'Outros'] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

export const INVOICE_STATUSES = ['Pendente de Pagamento', 'Pago', 'Vencido'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const TX_TYPES = ['receita', 'despesa'] as const;
export type TxType = (typeof TX_TYPES)[number];

export const PARTIES = ['advogado', 'cliente', 'ambos'] as const;
export type Party = (typeof PARTIES)[number];
export const PARTY_LABEL: Record<Party, string> = {
  advogado: 'Advogado responsável',
  cliente: 'Cliente',
  ambos: 'Cliente e advogado',
};

export const PROVINCES = [
  'Maputo Cidade', 'Maputo Província', 'Gaza', 'Inhambane', 'Sofala', 'Manica',
  'Tete', 'Zambézia', 'Nampula', 'Cabo Delgado', 'Niassa',
] as const;

export interface Base {
  id: string;
  orgId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member extends Base {
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
  /** Nº de Cédula Profissional / Ordem dos Advogados de Moçambique (OAM) */
  professionalId?: string;
  phone?: string;
  status: ActiveStatus;
  /** Dias de aviso escolhidos por esta pessoa. Ficam na nuvem para o alarme tocar fora do site. */
  alertDays?: number[];
  alertSound?: boolean;
}

export interface Client extends Base {
  type: ClientType;
  /** Nome completo (singular) ou Denominação/Razão social (coletiva) */
  name: string;
  nuit: string;
  phone?: string;
  email?: string;
  province?: string;
  city?: string;
  neighborhood?: string;
  address?: string;
  status: ActiveStatus;
  notes?: string;
}

export interface Case extends Base {
  number: string;
  court: string; // Vara / Tribunal / Secção
  judge?: string; // Juiz / Magistrado / Entidade
  area: Area;
  value: number; // Valor da causa (MZN)
  clientId: string;
  lawyerIds: string[];
  status: CaseStatus;
  description?: string;
  /** O que o cliente tem de entregar, pagar ou confirmar. */
  clientDuty?: string;
  /** O que o advogado responsável tem de preparar ou apresentar. */
  lawyerDuty?: string;
  openedAt: string; // YYYY-MM-DD
}

export interface CaseEvent extends Base {
  caseId: string;
  date: string; // YYYY-MM-DD
  title: string;
  description?: string;
  authorId?: string;
}

export interface Task extends Base {
  title: string;
  description?: string;
  priority: Priority;
  dueDate?: string;
  assigneeId?: string;
  caseId?: string;
  clientId?: string;
  status: TaskStatus;
}

export interface CalendarEvent extends Base {
  title: string;
  type: EventType;
  startAt: string; // ISO com offset
  endAt?: string;
  priority: Priority;
  caseId?: string;
  clientId?: string;
  assigneeId?: string;
  done: boolean;
  location?: string;
  notes?: string;
  /** Quantos dias antes o alerta toca. Se vazio, usa a preferência do utilizador (5 por omissão). */
  alertDays?: number;
  /** Vários dias de aviso para o mesmo evento. Cada um toca no seu dia. */
  alertOn?: number[];
  /** Quem tem de agir para o prazo ser cumprido. */
  party?: Party;
  /** Valor do custo ou preparo, quando o tipo é Custo. */
  amount?: number;
}

export interface DocumentItem extends Base {
  name: string;
  category: DocCategory;
  clientId?: string;
  caseId?: string;
  storagePath: string;
  mimeType?: string;
  size: number;
  version: number;
  uploadedBy?: string;
}

export interface Transaction extends Base {
  type: TxType;
  description: string;
  category: string;
  amount: number; // MZN, sempre positivo
  date: string;
  invoiceId?: string;
  caseId?: string;
  clientId?: string;
  memberId?: string; // advogado/membro a quem se atribui a receita
}

export interface Invoice extends Base {
  number: string;
  clientId: string;
  caseId?: string;
  description?: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  paidAt?: string;
}

/** Histórico de mudanças de estado, visível para toda a equipa. */
export type ActivityEntity =
  | 'members' | 'clients' | 'cases' | 'caseEvents' | 'tasks' | 'events'
  | 'documents' | 'transactions' | 'invoices' | 'provisionMoves';

export interface Activity extends Base {
  entity: ActivityEntity;
  entityId: string;
  title: string;
  field: string;
  from?: string;
  to: string;
  authorId?: string;
  /** Momento ISO da alteração. */
  at: string;
}

/** Dinheiro que o cliente entrega para cópias e deslocações, e o que a empresa adianta quando esse valor acaba. */
export const PROVISION_KINDS = ['disponibilizado', 'uso', 'acrescentado', 'reembolso'] as const;
export type ProvisionKind = (typeof PROVISION_KINDS)[number];
export const PROVISION_PURPOSES = ['copias', 'deslocamento', 'outro'] as const;
export type ProvisionPurpose = (typeof PROVISION_PURPOSES)[number];

export interface ProvisionMove extends Base {
  clientId: string;
  caseId?: string;
  kind: ProvisionKind;
  purpose?: ProvisionPurpose;
  amount: number;
  note?: string;
  date: string;
  authorId?: string;
}

export interface Database {
  members: Member[];
  clients: Client[];
  cases: Case[];
  caseEvents: CaseEvent[];
  tasks: Task[];
  events: CalendarEvent[];
  documents: DocumentItem[];
  transactions: Transaction[];
  invoices: Invoice[];
  activity: Activity[];
  provisionMoves: ProvisionMove[];
}
export type TableName = keyof Database;
export type Row<K extends TableName> = Database[K][number];
export const TABLES: TableName[] = [
  'members', 'clients', 'cases', 'caseEvents', 'tasks', 'events', 'documents', 'transactions', 'invoices', 'activity', 'provisionMoves',
];
export const emptyDb = (): Database => ({
  members: [], clients: [], cases: [], caseEvents: [], tasks: [], events: [], documents: [], transactions: [], invoices: [], activity: [], provisionMoves: [],
});
