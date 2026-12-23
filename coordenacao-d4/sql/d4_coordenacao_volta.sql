-- D4 · volta de d4_coordenacao.sql. As tarefas e ordens já criadas continuam na Central, com as regras dela; só a coordenação sai.
-- Recusa se houver proposta autorizada vigente: suspenda antes (senão a fila ficaria sem as travas de autorização).
begin;
do $$ begin
  if exists (select 1 from pts_hml.d4_co_propostas where estado = 'autorizada' and autorizada_ate > now()) then raise exception 'há proposta autorizada vigente: suspenda antes de voltar'; end if;
  if exists (select 1 from pts_hml.d4_ac_demandas where id like 'PRP-%' and codigo is null) then
    delete from pts_hml.d4_ac_demandas where id like 'PRP-%' and codigo is null; end if;   -- sem a coordenação, a fila antiga não as emite
end $$;
drop trigger if exists d4_co_guarda_emissao on pts_hml.d4_ac_demandas;
drop trigger if exists d4_co_guarda_acionamento on pts_hml.acionamentos_central;
drop function if exists public.pts_d4_coordenacao(text, jsonb);
drop function if exists pts_hml.d4_co_guarda_emissao(), pts_hml.d4_co_guarda_acionamento(), pts_hml.d4_co_bloqueio(text, text, text, boolean), pts_hml.d4_co_esperada(text), pts_hml.d4_co_espera_central(text, text), pts_hml.d4_co_custodia(timestamptz);
drop function if exists pts_hml.d4_co_vigencia(pts_hml.d4_co_propostas), pts_hml.d4_co_saldo(pts_hml.d4_co_propostas, text), pts_hml.d4_co_limites(pts_hml.d4_co_propostas), pts_hml.d4_co_auditoria_perdida(text), pts_hml.d4_co_em_aberto(text), pts_hml.d4_co_aviso_aberto(text), pts_hml.d4_co_atos(text), pts_hml.d4_co_parecer(text), pts_hml.d4_co_canal_d3(), pts_hml.d4_co_conta(pts_hml.ordens);
drop function if exists pts_hml.d4_co_ligado(), pts_hml.d4_co_custo(text), pts_hml.d4_co_apelido(text), pts_hml.d4_co_invisivel(text), pts_hml.d4_co_limpo(text);
drop function if exists pts_hml.d4_co_corpo(pts_hml.d4_co_propostas, text, int), pts_hml.d4_co_texto(pts_hml.d4_co_propostas);
drop table if exists pts_hml.d4_co_motivos, pts_hml.d4_co_avisos, pts_hml.d4_co_custos, pts_hml.d4_co_ordens, pts_hml.d4_co_itens, pts_hml.d4_co_assinaturas, pts_hml.d4_co_suspensoes, pts_hml.d4_co_propostas;
drop function if exists pts_hml.d4_co_protegida(), pts_hml.d4_co_suspensa(text), pts_hml.d4_co_ato(text);
delete from pts_hml.config where chave = 'd4_coordenacao';
commit;
