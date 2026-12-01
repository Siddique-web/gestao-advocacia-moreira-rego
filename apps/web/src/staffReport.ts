import { ROLE_LABEL, formatMZN, type Database, type Member } from '@adv/shared';
import type { DocLang, DocSection } from './exportDoc';

const ROLE_EN: Record<Member['role'], string> = {
  administrador: 'Administrator', advogado: 'Lawyer', estagiario: 'Trainee', administrativo: 'Office staff',
};

export interface StaffLine {
  member: Member;
  activeCases: number;
  totalCases: number;
  openTasks: number;
  doneTasks: number;
  hearingsDone: number;
  revenue: number;
}

export function staffLines(db: Database): StaffLine[] {
  return db.members.map((member) => {
    const cases = db.cases.filter((c) => c.lawyerIds.includes(member.id));
    const tasks = db.tasks.filter((t) => t.assigneeId === member.id);
    return {
      member,
      activeCases: cases.filter((c) => c.status !== 'Encerrado').length,
      totalCases: cases.length,
      openTasks: tasks.filter((t) => t.status !== 'Concluído').length,
      doneTasks: tasks.filter((t) => t.status === 'Concluído').length,
      hearingsDone: db.events.filter((e) => e.assigneeId === member.id && e.type === 'Audiência' && e.done).length,
      revenue: db.transactions.filter((t) => t.memberId === member.id && t.type === 'receita').reduce((s, t) => s + t.amount, 0),
    };
  }).sort((a, b) => b.doneTasks - a.doneTasks || b.activeCases - a.activeCases || a.member.name.localeCompare(b.member.name));
}

function role(member: Member, lang: DocLang) {
  return lang === 'en' ? ROLE_EN[member.role] : ROLE_LABEL[member.role];
}

export function staffSections(db: Database, lang: DocLang, onlyId?: string): { title: string; sections: DocSection[] } {
  const en = lang === 'en';
  const lines = staffLines(db).filter((line) => !onlyId || line.member.id === onlyId);
  const head = en
    ? ['Member', 'Role', 'Active cases', 'All cases', 'Open tasks', 'Tasks done', 'Hearings done', 'Fees recorded (MT)']
    : ['Membro', 'Papel', 'Casos ativos', 'Casos no total', 'Tarefas abertas', 'Tarefas concluídas', 'Audiências cumpridas', 'Honorários registados (MT)'];
  const rows = lines.map((line) => [
    line.member.name, role(line.member, lang), line.activeCases, line.totalCases, line.openTasks, line.doneTasks, line.hearingsDone, formatMZN(line.revenue),
  ]);
  const who = lines.length === 1 ? lines[0].member.name : (en ? 'the team' : 'a equipa');
  const title = en ? `Staff performance — ${who}` : `Desempenho — ${who}`;
  const note = en
    ? 'Counts come from the cases, tasks, hearings and fees already recorded. A higher number of finished tasks means more recorded work.'
    : 'As contagens vêm dos processos, tarefas, audiências e honorários já registados. Mais tarefas concluídas significa mais trabalho registado.';
  return {
    title,
    sections: [
      { heading: en ? 'How to read this' : 'Como ler', rows: [[en ? 'Note' : 'Nota', note]] },
      { heading: en ? 'Workload' : 'Carga de trabalho', rows: [head, ...rows] },
    ],
  };
}
