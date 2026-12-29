-- A área Disciplinar passa a chamar-se Transgressão.
-- Cole no SQL Editor do Supabase e carregue em Run.
-- Não apaga processos.

alter table public.cases drop constraint if exists cases_area_check;
update public.cases set area = 'Transgressão' where area = 'Disciplinar';
alter table public.cases add constraint cases_area_check check (area in (
  'Cível', 'Laboral', 'Criminal', 'Comercial/Societário', 'Fiscal/Tributário',
  'Administrativo', 'Família', 'Transgressão', 'Outras'
));
