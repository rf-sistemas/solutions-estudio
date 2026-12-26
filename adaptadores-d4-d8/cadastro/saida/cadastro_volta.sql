-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro b53edd6. PROPOSTA, NÃO APLICADA. Não editar à mão.
-- Só desfaz cadastro que nunca foi usado. Depois da primeira ordem, a volta é desativar-dN.sql: o histórico não se apaga.
begin;
do $$ begin
  if exists (select 1 from pts_hml.ordens where para in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8')) or exists (select 1 from pts_hml.acionamentos_central where agente in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8')) then raise exception 'PARAR: já há ordem de D4 a D8; use desativar-dN.sql'; end if;
end $$;
delete from pts_hml.d4_ac_perfis where agente in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8');
update pts_hml.config set valor = valor - array['desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8'] where chave = 'central_politica';
delete from pts_hml.canais where agente in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8');
delete from pts_hml.agentes where id in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8');
delete from pts_hml.chaves where emissor in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8');
delete from pts_hml.emissores where id in ('desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8');
commit;
