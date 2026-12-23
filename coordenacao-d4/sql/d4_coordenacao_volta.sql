-- D4 · volta de d4_coordenacao.sql. As tarefas e ordens já criadas continuam na Central, com as regras dela; só a coordenação sai.
-- F-2 (parecer D3 0f007b9): NADA assinado se perde. As oito tabelas saem de pts_hml para o esquema d4_guarda, as mesmas (não é cópia), ainda
-- só de inserção e sem acesso para ninguém além do administrador. d4_coordenacao.sql as traz de volta. Não apague d4_guarda.
-- Recusa se houver proposta autorizada vigente: suspenda antes (senão a fila ficaria sem as travas de autorização).
begin;
do $$ begin
  if to_regclass('pts_hml.d4_co_propostas') is null then return; end if;   -- já voltou
  if to_regclass('d4_guarda.d4_co_propostas') is not null then raise exception 'há tabelas da coordenação em pts_hml E em d4_guarda: nada foi desfeito; confira as duas antes'; end if;
  if exists (select 1 from pts_hml.d4_co_propostas where estado = 'autorizada' and autorizada_ate > now()) then raise exception 'há proposta autorizada vigente: suspenda antes de voltar'; end if;
  create schema if not exists d4_guarda; revoke all on schema d4_guarda from public;
  create table d4_guarda.d4_ac_demandas_fila as select * from pts_hml.d4_ac_demandas where id like 'PRP-%';   -- todas: a volta do acionamento, se vier depois, apaga a fila
  delete from pts_hml.d4_ac_demandas where id like 'PRP-%' and codigo is null;   -- sem a coordenação, a fila antiga não as emite
end $$;
drop trigger if exists d4_co_guarda_emissao on pts_hml.d4_ac_demandas;
drop trigger if exists d4_co_guarda_acionamento on pts_hml.acionamentos_central;
drop trigger if exists d4_co_guarda_fase on pts_hml.ordem_atividade;
drop function if exists public.pts_d4_coordenacao(text, jsonb);
drop function if exists pts_hml.d4_co_interromper(text, jsonb), pts_hml.d4_co_guarda_fase(), pts_hml.d4_co_motivo(text), pts_hml.d4_co_guarda_emissao(), pts_hml.d4_co_guarda_acionamento(), pts_hml.d4_co_bloqueio(text, text, text, boolean), pts_hml.d4_co_esperada(text), pts_hml.d4_co_espera_central(text, text), pts_hml.d4_co_custodia(timestamptz);
drop function if exists pts_hml.d4_co_vigencia(pts_hml.d4_co_propostas), pts_hml.d4_co_saldo(pts_hml.d4_co_propostas, text), pts_hml.d4_co_limites(pts_hml.d4_co_propostas), pts_hml.d4_co_auditoria_perdida(text), pts_hml.d4_co_recente(text), pts_hml.d4_co_em_aberto(text), pts_hml.d4_co_aviso_aberto(text), pts_hml.d4_co_atos(text), pts_hml.d4_co_parecer(text), pts_hml.d4_co_canal_d3(), pts_hml.d4_co_conta(pts_hml.ordens);
drop function if exists pts_hml.d4_co_ligado(), pts_hml.d4_co_custo(text), pts_hml.d4_co_apelido(text), pts_hml.d4_co_invisivel(text), pts_hml.d4_co_limpo(text);
drop function if exists pts_hml.d4_co_corpo(pts_hml.d4_co_propostas, text, int), pts_hml.d4_co_texto(pts_hml.d4_co_propostas);
do $$ declare t text; begin
  if to_regclass('pts_hml.d4_co_propostas') is null then return; end if;
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_suspensoes','d4_co_itens','d4_co_ordens','d4_co_custos','d4_co_avisos','d4_co_motivos'] loop
    execute format('alter table pts_hml.%I set schema d4_guarda', t); execute format('revoke all on d4_guarda.%I from service_role', t); end loop;
  revoke all on d4_guarda.d4_ac_demandas_fila from public, anon, authenticated, service_role;
  alter function pts_hml.d4_co_protegida() set schema d4_guarda;   -- a trava que impede apagar ou mudar vai junto
  if not exists (select 1 from d4_guarda.d4_co_propostas) and not exists (select 1 from d4_guarda.d4_ac_demandas_fila) then   -- nunca usada: não há o que guardar
    drop table d4_guarda.d4_co_motivos, d4_guarda.d4_co_avisos, d4_guarda.d4_co_custos, d4_guarda.d4_co_ordens, d4_guarda.d4_co_itens, d4_guarda.d4_co_assinaturas, d4_guarda.d4_co_suspensoes, d4_guarda.d4_co_propostas, d4_guarda.d4_ac_demandas_fila;
    drop function d4_guarda.d4_co_protegida(); drop schema d4_guarda; end if;
end $$;
drop function if exists pts_hml.d4_co_suspensa(text), pts_hml.d4_co_ato(text);
delete from pts_hml.config where chave = 'd4_coordenacao';
commit;
