-- D2 · LIGAR (só depois do parecer do D3 e com autorização do Renato). Nenhum segredo entra aqui: só o SHA-256 do token, que é público e vem da tela credencial-d2.html.
-- Antes, na MESMA sessão:  set d2.token_sha256 = '<64 hexadecimais>';
-- Troca o dono da caixa do agente desenvolvedor-2: de ia-propria para d2-hml. A IA própria segue com o emissor dela, sem mudança no que faz sozinha.
begin;
set local lock_timeout = '5s';
do $l$ declare s text := current_setting('d2.token_sha256', true); begin
  if to_regprocedure('joana_memoria._d2_ligado()') is null then raise exception 'PARAR: instalar d2_integracao.sql antes'; end if;
  if coalesce(s, '') !~ '^[0-9a-f]{64}$' then raise exception 'PARAR: falta o SHA-256 do token (set d2.token_sha256)'; end if;
  if exists (select 1 from pts_hml.emissores where token_sha256 = s and id <> 'd2-hml') then raise exception 'PARAR: este token é de outro emissor'; end if;
  if not exists (select 1 from pts_hml.canais where agente = 'desenvolvedor-2' and emissor = 'd2-hml' and tipo = 'claude_code_api') then raise exception 'PARAR: o canal do D2 não é o esperado'; end if;
  if exists (select 1 from pts_hml.ordens where para = 'desenvolvedor-2' and tipo <> 'controle' and estado in ('acionada', 'recebida', 'em_execucao')) then raise exception 'PARAR: há ordem do D2 em curso'; end if;
  insert into pts_hml.chaves (emissor, chave_id, ativa, origem, env_nome) values ('d2-hml', 'k1', true, 'env', 'PTS_HMAC_D2_HML')
    on conflict (emissor, chave_id) do update set ativa = true, origem = 'env', env_nome = excluded.env_nome, vault_nome = null;
  update pts_hml.emissores set token_sha256 = s, ativo = true, expira_em = now() + interval '90 days' where id = 'd2-hml';
  if not found then raise exception 'PARAR: emissor d2-hml inexistente'; end if;
  update pts_hml.emissores set agentes = array_remove(agentes, 'desenvolvedor-2') where id = 'ia-propria';
  update pts_hml.agentes set emissor = 'd2-hml' where id = 'desenvolvedor-2';
  update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-2}', (valor->'desenvolvedor-2') - 'motivo' || '{"bloqueado": false, "obs": "rotina do D2 no plano Claude já contratado: sem despesa por acionamento"}') where chave = 'central_politica';
  update joana_memoria.config set valor = 'true', por = 'd2-integracao', em = now() where chave = 'd2_executor';
end $l$;
commit;
select e.id, e.ativo, e.expira_em, (select valor #> '{desenvolvedor-2,bloqueado}' from pts_hml.config where chave = 'central_politica') as bloqueado, joana_memoria._d2_ligado() as pedidos_ao_d2 from pts_hml.emissores e where e.id = 'd2-hml';
