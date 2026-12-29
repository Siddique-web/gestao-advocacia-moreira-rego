import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'pt' | 'en';

const KEY = 'adv.lang';

const dict = {
  pt: {
    nav_panel: 'Painel', nav_clients: 'Clientes', nav_cases: 'Casos', nav_tasks: 'Tarefas', nav_calendar: 'Calendário',
    nav_documents: 'Documentos', nav_finance: 'Financeiro', nav_provision: 'Provisão', nav_team: 'Equipa', nav_reports: 'Relatórios', nav_settings: 'Configurações',
    search: 'Pesquisar processos, clientes, NUIT, tarefas…', none: 'Sem resultados.',
    new: '+ Novo', kind_client: 'Cliente', kind_case: 'Processo', kind_task: 'Tarefa', kind_deadline: 'Prazo ou audiência', kind_doc: 'Documento', kind_invoice: 'Fatura',
    out: 'Sair', cloud: 'Nuvem', open_menu: 'Abrir menu', close_menu: 'Fechar menu',
    loading: 'A carregar…', opening: 'A abrir…',
    password: 'Palavra-passe', enter: 'Entrar', entering: 'A entrar…',
    dash: 'Estatísticas do escritório',
    clients_title: 'Clientes', clients_sub: 'clientes em carteira',
    cases_title: 'Casos e processos', cases_sub: 'ativos', cases_total: 'no total',
    cases_search: 'Pesquisar nº, tribunal, secção ou cliente…', all_status: 'Todos os estados', all_areas: 'Todas as áreas', all_clients: 'Todos os clientes',
    import: 'Importar', new_case: '+ Novo caso',
    tasks_title: 'Tarefas', tasks_sub: 'Quadro Kanban da equipa',
    cal_title: 'Calendário e prazos', cal_sub: 'Audiências, prazos, reuniões e expedientes para reagir',
    docs_title: 'Documentos', docs_sub: 'Contratos, petições, procurações, pareceres e comprovativos',
    fin_title: 'Financeiro', fin_sub: 'Entradas, saídas e faturação em MZN',
    team_title: 'Equipa', team_sub: 'Membros, papéis e carga de trabalho',
    rep_title: 'Relatórios', rep_sub: 'Visão analítica para tomada de decisão',
    set_title: 'Configurações e perfil',
    alert_title: 'Alertas de prazos e multas',
    alert_help: 'Escolha um ou vários dias. O alarme toca em cada dia marcado, no próprio dia e se o prazo já estiver em atraso, com o título e o assunto do evento. Continua a tocar até desligar o alarme. No telemóvel, depois do início de sessão e de permitir os avisos, toca mesmo com a aplicação fechada.',
    alert_when: 'Avisar nestes dias antes',
    alert_sound: 'Som do alerta',
    alert_sound_label: 'Tocar um sinal quando houver prazo, custo, reação ou dívida no dia escolhido',
    day: 'dia', days: 'dias',
    staff: 'Desempenho',
    pending_pt: 'Pendentes PT', pending_en: 'Pendentes EN',
  },
  en: {
    nav_panel: 'Dashboard', nav_clients: 'Clients', nav_cases: 'Cases', nav_tasks: 'Tasks', nav_calendar: 'Calendar',
    nav_documents: 'Documents', nav_finance: 'Finance', nav_provision: 'Provision', nav_team: 'Team', nav_reports: 'Reports', nav_settings: 'Settings',
    search: 'Search cases, clients, NUIT, tasks…', none: 'No results.',
    new: '+ New', kind_client: 'Client', kind_case: 'Case', kind_task: 'Task', kind_deadline: 'Deadline or hearing', kind_doc: 'Document', kind_invoice: 'Invoice',
    out: 'Sign out', cloud: 'Cloud', open_menu: 'Open menu', close_menu: 'Close menu',
    loading: 'Loading…', opening: 'Opening…',
    password: 'Password', enter: 'Sign in', entering: 'Signing in…',
    dash: 'Office statistics',
    clients_title: 'Clients', clients_sub: 'clients on the books',
    cases_title: 'Cases', cases_sub: 'active', cases_total: 'in total',
    cases_search: 'Search number, court, section or client…', all_status: 'All statuses', all_areas: 'All areas', all_clients: 'All clients',
    import: 'Import', new_case: '+ New case',
    tasks_title: 'Tasks', tasks_sub: 'Team kanban board',
    cal_title: 'Calendar and deadlines', cal_sub: 'Hearings, deadlines, meetings and reaction filings',
    docs_title: 'Documents', docs_sub: 'Contracts, pleadings, powers of attorney, opinions and receipts',
    fin_title: 'Finance', fin_sub: 'Income, expenses and invoices in MZN',
    team_title: 'Team', team_sub: 'Members, roles and workload',
    rep_title: 'Reports', rep_sub: 'Figures for decisions',
    set_title: 'Settings and profile',
    alert_title: 'Deadline and fine alerts',
    alert_help: 'Choose one or several days. The alarm sounds on each chosen day, on the day itself, and if the deadline is already overdue, with the event title and subject. It keeps sounding until you turn the alarm off. On a phone, after sign-in and allowing notices, it still sounds when the app is closed.',
    alert_when: 'Alert this many days before',
    alert_sound: 'Alert sound',
    alert_sound_label: 'Play a sound when a deadline, cost, reaction filing or debt falls on a chosen day',
    day: 'day', days: 'days',
    staff: 'Performance',
    pending_pt: 'Pending PT', pending_en: 'Pending EN',
  },
} as const;

export type CopyKey = keyof typeof dict.pt;

const Ctx = createContext<{ lang: Lang; setLang: (lang: Lang) => void; t: (key: CopyKey) => string }>({
  lang: 'pt', setLang: () => undefined, t: (key) => dict.pt[key],
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(KEY) === 'en' ? 'en' : 'pt'));
  useEffect(() => {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-MZ';
  }, [lang]);
  const setLang = (next: Lang) => setLangState(next);
  const t = (key: CopyKey) => dict[lang][key];
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}

export function LanguageButton() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={lang === 'en' ? 'Language' : 'Língua'}>
      <button type="button" className={lang === 'pt' ? 'on' : ''} onClick={() => setLang('pt')}>PT</button>
      <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
    </div>
  );
}
