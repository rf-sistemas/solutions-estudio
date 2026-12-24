-- LIGAR (só o Renato, depois do parecer do D3 e com autorização própria). Libera o D3 na política SÓ com a guarda instalada e liga o
-- interruptor, na mesma transação. Piloto: no máximo 2 despertares por janela (a ordem e a recuperação dela). Sozinho não aciona nada: falta a JANELA/2 com passkey.
-- DESLIGAR na hora (não fecha a janela do D1):
--   update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_despertar';
begin;
do $$ declare c pts_hml.canais; begin
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname = 'd3_despertar_guarda' and tgenabled = 'O') then raise exception 'PARAR: guarda do D3 não instalada'; end if;
  if (select prosrc from pg_proc where oid = 'public.pts_d3(text,jsonb)'::regprocedure) not like '%return pts_hml.d3_executar_sessao(p);%'
     or not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and tgname = 'd3_fase_da_dona' and tgenabled = 'O')
     or not exists (select 1 from cron.job where jobname = 'pts-hml-d3-parada') then raise exception 'PARAR: falta a barreira de sessão única (d3_sessao_unica.sql, A-1)'; end if;
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  select * into c from pts_hml.canais where agente = 'desenvolvedor-3';
  if c.tipo is distinct from 'claude_code_api' or c.ativo then raise exception 'PARAR: canal do D3 deveria ser claude_code_api e estar inativo (quem liga é a janela)'; end if;
  if (pts_hml.cfg('d3_direto')->'ativo') is distinct from 'true'::jsonb or (pts_hml.d3_chave_ativa(c.emissor)).seq is null then raise exception 'PARAR: canal direto desligado ou sem chave ativa'; end if;
  if not exists (select 1 from pts_hml.emissores where id = c.emissor and ativo and (expira_em is null or expira_em > now() + interval '1 day')) then raise exception 'PARAR: emissor do D3 inativo ou vencendo em menos de 1 dia'; end if;
  if (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean is distinct from true then raise exception 'PARAR: política do D3 fora do estado esperado (bloqueado)'; end if;
end $$;
update pts_hml.config set valor = valor || jsonb_build_object('ativo', true, 'politica_anterior', pts_hml.cfg('central_politica')->'desenvolvedor-3') where chave = 'd3_despertar';
update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3}', (valor->'desenvolvedor-3') || '{"bloqueado": false, "max_janela": 2, "motivo": "despertar do D3 com guarda d3_despertar (piloto)"}') where chave = 'central_politica';
commit;
