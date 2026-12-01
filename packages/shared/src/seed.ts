import type { Database } from './types';
import { addDays, todayISO } from './format';

export const ORG_ID = 'org-demo';

/** Dados demo realistas (nomes fictícios) — datas relativas a "hoje" para o painel parecer sempre vivo. */
export function buildSeed(): Database {
  const today = todayISO();
  const d = (n: number) => addDays(today, n);
  const at = (n: number, hh: string) => `${d(n)}T${hh}:00+02:00`;
  const now = new Date().toISOString();
  const b = (id: string) => ({ id, orgId: ORG_ID, createdAt: now, updatedAt: now });

  const members: Database['members'] = [
    { ...b('m1'), name: 'Dra. Amélia Machava', email: 'admin@demo.co.mz', role: 'administrador', professionalId: 'OAM-1042', phone: '+258 84 301 1122', status: 'Ativo' },
    { ...b('m2'), name: 'Dr. Carlos Tembe', email: 'advogado@demo.co.mz', role: 'advogado', professionalId: 'OAM-2210', phone: '+258 82 455 7788', status: 'Ativo' },
    { ...b('m3'), name: 'Dra. Naíra Cumbe', email: 'naira@demo.co.mz', role: 'advogado', professionalId: 'OAM-3057', phone: '+258 86 120 4455', status: 'Ativo' },
    { ...b('m4'), name: 'Sheila Mondlane', email: 'estagiario@demo.co.mz', role: 'estagiario', phone: '+258 87 777 0101', status: 'Ativo' },
    { ...b('m5'), name: 'Hélder Sitoe', email: 'administrativo@demo.co.mz', role: 'administrativo', phone: '+258 84 222 9090', status: 'Ativo' },
  ];

  const clients: Database['clients'] = [
    { ...b('c1'), type: 'coletiva', name: 'Construções do Índico, Lda', nuit: '400123456', phone: '+258 21 300 100', email: 'juridico@construcoesindico.co.mz', province: 'Maputo Cidade', city: 'Maputo', neighborhood: 'Polana Cimento', address: 'Av. 24 de Julho, nº 1500', status: 'Ativo', notes: 'Cliente desde 2021. Contratos de empreitada.' },
    { ...b('c2'), type: 'coletiva', name: 'Agro Zambeze, S.A.', nuit: '400987654', phone: '+258 25 321 500', email: 'geral@agrozambeze.co.mz', province: 'Sofala', city: 'Beira', neighborhood: 'Ponta-Gêa', address: 'Rua Major Serpa Pinto, 220', status: 'Ativo' },
    { ...b('c3'), type: 'singular', name: 'Joaquim Armando Nhaca', nuit: '104522873', phone: '+258 84 555 1212', email: 'j.nhaca@gmail.com', province: 'Gaza', city: 'Xai-Xai', neighborhood: 'Chongoene', status: 'Ativo', notes: 'Litígio de terras (DUAT).' },
    { ...b('c4'), type: 'singular', name: 'Fátima Issufo Mussá', nuit: '107733210', phone: '+258 86 909 3344', email: 'fatima.mussa@outlook.com', province: 'Nampula', city: 'Nampula', neighborhood: 'Muhala', status: 'Ativo' },
    { ...b('c5'), type: 'coletiva', name: 'Transportes Save, Lda', nuit: '400555777', phone: '+258 23 580 410', email: 'admin@transportessave.co.mz', province: 'Inhambane', city: 'Maxixe', status: 'Ativo' },
    { ...b('c6'), type: 'singular', name: 'Rui Manuel Chivambo', nuit: '109001122', phone: '+258 82 100 2020', province: 'Maputo Província', city: 'Matola', neighborhood: 'Machava', status: 'Inativo', notes: 'Processo encerrado em 2025.' },
  ];

  const cases: Database['cases'] = [
    { ...b('p1'), number: '124/2026-C', court: 'Tribunal Judicial da Cidade de Maputo — 3.ª Secção Cível', judge: 'Dr. Estêvão Macamo', area: 'Cível', value: 4500000, clientId: 'c1', lawyerIds: ['m2'], status: 'Em Andamento', description: 'Ação de cumprimento contratual — empreitada de obra.', clientDuty: 'Entregar os autos de medição e o comprovativo do último pagamento à empreiteira.', lawyerDuty: 'Apresentar a réplica à contestação dentro do prazo do tribunal.', openedAt: d(-120) },
    { ...b('p2'), number: '31/2026-L', court: 'Tribunal do Trabalho da Beira', judge: 'Dra. Graça Nhantumbo', area: 'Laboral', value: 850000, clientId: 'c2', lawyerIds: ['m3'], status: 'Aberto', description: 'Impugnação de despedimento por justa causa.', openedAt: d(-45) },
    { ...b('p3'), number: '77/2025-F', court: 'Tribunal Judicial do Distrito de Xai-Xai', judge: 'Dr. Armando Cossa', area: 'Família', value: 0, clientId: 'c3', lawyerIds: ['m3', 'm4'], status: 'Em Andamento', description: 'Partilha de bens e regulação do poder paternal.', openedAt: d(-200) },
    { ...b('p4'), number: '12/2026-CS', court: 'Tribunal Judicial da Província de Sofala — Secção Comercial', area: 'Comercial/Societário', value: 12800000, clientId: 'c2', lawyerIds: ['m1', 'm2'], status: 'Em Andamento', description: 'Dissolução e liquidação de sociedade comercial.', openedAt: d(-90) },
    { ...b('p5'), number: '208/2026-FT', court: 'Tribunal Fiscal da Cidade de Maputo', judge: 'Dr. Ismael Zandamela', area: 'Fiscal/Tributário', value: 2300000, clientId: 'c5', lawyerIds: ['m1'], status: 'Suspenso', description: 'Impugnação de liquidação adicional de IVA.', openedAt: d(-150) },
    { ...b('p6'), number: '09/2026-A', court: 'Tribunal Administrativo — 1.ª Secção', area: 'Administrativo', value: 1100000, clientId: 'c1', lawyerIds: ['m2'], status: 'Aberto', description: 'Recurso contencioso de anulação de ato de licenciamento.', clientDuty: 'Confirmar se pretende manter o pedido de suspensão da eficácia do ato.', lawyerDuty: 'Pronunciar-se sobre a notificação do tribunal antes de correr multa.', openedAt: d(-20) },
    { ...b('p7'), number: '301/2024-CR', court: 'Tribunal Judicial da Cidade da Matola — 2.ª Secção Criminal', judge: 'Dr. Salomão Bila', area: 'Criminal', value: 0, clientId: 'c6', lawyerIds: ['m3'], status: 'Encerrado', description: 'Defesa em processo de querela — absolvição.', openedAt: d(-400) },
    { ...b('p8'), number: '04/2026-D', court: 'Comissão de Inquérito — Agro Zambeze', area: 'Disciplinar', value: 0, clientId: 'c2', lawyerIds: ['m3'], status: 'Em Andamento', description: 'Processo disciplinar por incumprimento de deveres laborais.', clientDuty: 'Entregar o processo individual do trabalhador.', lawyerDuty: 'Preparar a resposta à nota de culpa.', openedAt: d(-15) },
  ];

  const caseEvents: Database['caseEvents'] = [
    { ...b('e1'), caseId: 'p1', date: d(-120), title: 'Petição inicial entregue', authorId: 'm2' },
    { ...b('e2'), caseId: 'p1', date: d(-80), title: 'Citação da parte contrária', description: 'Citação efetuada por oficial de diligências.', authorId: 'm2' },
    { ...b('e3'), caseId: 'p1', date: d(-30), title: 'Contestação recebida', description: 'Contestação com pedido reconvencional; análise em curso.', authorId: 'm2' },
    { ...b('e4'), caseId: 'p2', date: d(-45), title: 'Processo registado', authorId: 'm3' },
    { ...b('e5'), caseId: 'p4', date: d(-60), title: 'Reunião com sócios', description: 'Acordo preliminar sobre partilha do ativo.', authorId: 'm1' },
  ];

  const tasks: Database['tasks'] = [
    { ...b('t1'), title: 'Preparar réplica à contestação', description: 'Rebater pedido reconvencional (p. 124/2026-C).', priority: 'Urgente', dueDate: d(2), assigneeId: 'm2', caseId: 'p1', status: 'Em Progresso' },
    { ...b('t2'), title: 'Recolher certidões de registo comercial', priority: 'Média', dueDate: d(6), assigneeId: 'm4', caseId: 'p4', status: 'Novo' },
    { ...b('t3'), title: 'Redigir procuração forense — Agro Zambeze', priority: 'Alta', dueDate: d(1), assigneeId: 'm5', clientId: 'c2', status: 'Novo' },
    { ...b('t4'), title: 'Parecer sobre IVA — Transportes Save', priority: 'Alta', dueDate: d(9), assigneeId: 'm1', caseId: 'p5', status: 'Em Progresso' },
    { ...b('t5'), title: 'Arquivar documentação do caso 301/2024-CR', priority: 'Baixa', dueDate: d(-3), assigneeId: 'm5', caseId: 'p7', status: 'Concluído' },
    { ...b('t6'), title: 'Enviar nota de honorários — Construções do Índico', priority: 'Média', dueDate: d(0), assigneeId: 'm5', clientId: 'c1', status: 'Novo' },
    { ...b('t7'), title: 'Preparar audiência — despedimento', priority: 'Urgente', dueDate: d(4), assigneeId: 'm3', caseId: 'p2', status: 'Novo' },
    { ...b('t8'), title: 'Pesquisa jurisprudencial (DUAT)', priority: 'Baixa', dueDate: d(12), assigneeId: 'm4', caseId: 'p3', status: 'Em Progresso' },
    { ...b('t9'), title: 'Reconciliar pagamentos do mês', priority: 'Média', dueDate: d(-1), assigneeId: 'm5', status: 'Concluído' },
  ];

  const events: Database['events'] = [
    { ...b('v1'), title: 'Audiência de discussão e julgamento — 31/2026-L', type: 'Audiência', startAt: at(3, '09:00'), priority: 'Urgente', caseId: 'p2', clientId: 'c2', assigneeId: 'm3', done: false, location: 'Tribunal do Trabalho da Beira' },
    { ...b('v2'), title: 'Prazo: réplica (124/2026-C)', type: 'Pronúncia', startAt: at(2, '15:30'), priority: 'Urgente', caseId: 'p1', clientId: 'c1', assigneeId: 'm2', done: false, alertDays: 5, party: 'advogado', notes: 'Resposta à contestação. Sem peça a tempo, o tribunal pode aplicar multa.' },
    { ...b('v3'), title: 'Prazo: resposta ao recurso (09/2026-A)', type: 'Pronúncia', startAt: at(-1, '12:00'), priority: 'Alta', caseId: 'p6', clientId: 'c1', assigneeId: 'm2', done: false, alertDays: 5, party: 'ambos', notes: 'Notificação do tribunal por responder. Risco de multa por atraso.' },
    { ...b('v4'), title: 'Reunião com sócios da Agro Zambeze', type: 'Reunião', startAt: at(1, '10:00'), priority: 'Média', caseId: 'p4', clientId: 'c2', assigneeId: 'm1', done: false, location: 'Escritório — Sala 2' },
    { ...b('v5'), title: 'Audiência preliminar — 77/2025-F', type: 'Audiência', startAt: at(8, '08:30'), priority: 'Alta', caseId: 'p3', clientId: 'c3', assigneeId: 'm3', done: false, location: 'Tribunal Judicial de Xai-Xai' },
    { ...b('v6'), title: 'Pagamento de preparos (208/2026-FT)', type: 'Custo', startAt: at(6, '16:00'), priority: 'Média', caseId: 'p5', clientId: 'c5', assigneeId: 'm1', done: false, alertDays: 7, party: 'cliente', amount: 45000, notes: 'Preparo que o cliente tem de depositar. O advogado confirma o comprovativo.' },
    { ...b('v7'), title: 'Reunião de equipa semanal', type: 'Reunião', startAt: at(5, '08:00'), priority: 'Baixa', assigneeId: 'm1', done: false },
    { ...b('v8'), title: 'Audiência — 301/2024-CR (sentença)', type: 'Audiência', startAt: at(-20, '09:00'), priority: 'Alta', caseId: 'p7', clientId: 'c6', assigneeId: 'm3', done: true },
    { ...b('v9'), title: 'Expediente para reagir — nota de culpa (04/2026-D)', type: 'Reação', startAt: at(1, '17:00'), priority: 'Urgente', caseId: 'p8', clientId: 'c2', assigneeId: 'm3', done: false, alertDays: 5, alertOn: [5, 2, 1], party: 'advogado', notes: 'Prazo para reagir à nota de culpa. O alarme toca em cada dia escolhido.' },
  ];

  const documents: Database['documents'] = [
    { ...b('d1'), name: 'Contrato de Empreitada — Construções do Índico.pdf', category: 'Contratos', clientId: 'c1', caseId: 'p1', storagePath: 'demo/seed-1', mimeType: 'application/pdf', size: 482311, version: 2, uploadedBy: 'm2' },
    { ...b('d2'), name: 'Petição Inicial 124-2026-C.docx', category: 'Petições', clientId: 'c1', caseId: 'p1', storagePath: 'demo/seed-2', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 96120, version: 1, uploadedBy: 'm2' },
    { ...b('d3'), name: 'Procuração Forense — Agro Zambeze.pdf', category: 'Procurações', clientId: 'c2', storagePath: 'demo/seed-3', mimeType: 'application/pdf', size: 150400, version: 1, uploadedBy: 'm5' },
    { ...b('d4'), name: 'Comprovativo de Pagamento — Honorários.jpg', category: 'Comprovativos', clientId: 'c5', caseId: 'p5', storagePath: 'demo/seed-4', mimeType: 'image/jpeg', size: 240000, version: 1, uploadedBy: 'm5' },
  ];

  const invoices: Database['invoices'] = [
    { ...b('i1'), number: 'FT-2026/001', clientId: 'c1', caseId: 'p1', description: 'Honorários — fase de instrução', amount: 650000, issueDate: d(-70), dueDate: d(-40), status: 'Pago', paidAt: d(-42) },
    { ...b('i2'), number: 'FT-2026/002', clientId: 'c2', caseId: 'p4', description: 'Honorários — liquidação societária (1.ª tranche)', amount: 1200000, issueDate: d(-35), dueDate: d(-5), status: 'Pendente de Pagamento' },
    { ...b('i3'), number: 'FT-2026/003', clientId: 'c5', caseId: 'p5', description: 'Parecer fiscal e impugnação', amount: 380000, issueDate: d(-10), dueDate: d(20), status: 'Pendente de Pagamento' },
    { ...b('i4'), number: 'FT-2026/004', clientId: 'c2', caseId: 'p2', description: 'Provisão — contencioso laboral', amount: 150000, issueDate: d(-25), dueDate: d(-12), status: 'Pago', paidAt: d(-14) },
    { ...b('i5'), number: 'FT-2026/005', clientId: 'c1', caseId: 'p6', description: 'Honorários — recurso contencioso', amount: 420000, issueDate: d(-2), dueDate: d(28), status: 'Pendente de Pagamento' },
  ];

  // Movimentos dos últimos 6 meses
  const transactions: Database['transactions'] = [];
  const rev = [520000, 780000, 640000, 910000, 700000, 860000];
  const exp = [310000, 290000, 355000, 300000, 340000, 320000];
  const owners = ['m2', 'm3', 'm1', 'm2', 'm3', 'm2'];
  for (let i = 0; i < 6; i++) {
    const base = -30 * i - 6;
    transactions.push(
      { ...b(`x${i}a`), type: 'receita', description: 'Honorários de patrocínio judiciário', category: 'Honorários', amount: rev[i], date: d(base), memberId: owners[i], caseId: i % 2 ? 'p2' : 'p1', clientId: i % 2 ? 'c2' : 'c1' },
      { ...b(`x${i}b`), type: 'despesa', description: 'Renda e condomínio do escritório', category: 'Instalações', amount: 180000, date: d(base - 2) },
      { ...b(`x${i}c`), type: 'despesa', description: 'Salários e INSS', category: 'Pessoal', amount: exp[i] - 180000 + 90000, date: d(base - 1) },
    );
  }
  transactions.push(
    { ...b('x-i1'), type: 'receita', description: 'Fatura FT-2026/001', category: 'Honorários', amount: 650000, date: d(-42), invoiceId: 'i1', clientId: 'c1', caseId: 'p1', memberId: 'm2' },
    { ...b('x-i4'), type: 'receita', description: 'Fatura FT-2026/004', category: 'Honorários', amount: 150000, date: d(-14), invoiceId: 'i4', clientId: 'c2', caseId: 'p2', memberId: 'm3' },
    { ...b('x-e1'), type: 'despesa', description: 'Custas judiciais e preparos', category: 'Custas', amount: 45000, date: d(-9), caseId: 'p5' },
  );

  const provisionMoves: Database['provisionMoves'] = [
    { ...b('pv1'), clientId: 'c1', caseId: 'p1', kind: 'disponibilizado', amount: 20000, date: d(-12), note: 'Valor entregue para cópias e deslocações do processo 124/2026-C.', authorId: 'm5' },
    { ...b('pv2'), clientId: 'c1', caseId: 'p1', kind: 'uso', purpose: 'copias', amount: 3500, date: d(-8), note: 'Cópias das peças e do contrato de empreitada.', authorId: 'm2' },
    { ...b('pv3'), clientId: 'c1', caseId: 'p6', kind: 'uso', purpose: 'deslocamento', amount: 4200, date: d(-3), note: 'Deslocação a Maputo para a notificação do tribunal administrativo.', authorId: 'm2' },
    { ...b('pv4'), clientId: 'c2', caseId: 'p2', kind: 'disponibilizado', amount: 5000, date: d(-10), note: 'Provisão para o processo laboral.', authorId: 'm5' },
    { ...b('pv5'), clientId: 'c2', caseId: 'p2', kind: 'uso', purpose: 'copias', amount: 5000, date: d(-4), note: 'Cópias do processo individual e da nota de despedimento.', authorId: 'm3' },
    { ...b('pv6'), clientId: 'c2', caseId: 'p2', kind: 'acrescentado', purpose: 'deslocamento', amount: 2800, date: d(-2), note: 'A provisão do cliente terminou. A empresa adiantou a deslocação à Beira.', authorId: 'm3' },
    { ...b('pv7'), clientId: 'c2', caseId: 'p2', kind: 'uso', purpose: 'deslocamento', amount: 2800, date: d(-2), note: 'Deslocação à Beira para a audiência de trabalho.', authorId: 'm3' },
  ];

  return { members, clients, cases, caseEvents, tasks, events, documents, transactions, invoices, activity: [], provisionMoves };
}
