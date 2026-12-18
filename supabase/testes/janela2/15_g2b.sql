-- G-2b (parecer D3 cfd43ba, D3-D09/D10) — banco próprio (cópia de jbase: janela2 0011b75 + delta pts_hml_janela2_g2b.sql).
-- Só em Postgres DESCARTÁVEL (montado por rodar.sh). Nunca no banco real. Cabeçalho e auxiliares iguais ao 10_testes.sql.
-- Cada caso grava uma linha em resultado(caso, ok, detalhe); o rodar.sh falha se algum ok = false.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create temp table resultado (n serial, caso text, ok boolean, detalhe text);
create or replace function pg_temp.ok(c text, cond boolean, d text default null) returns void language sql as
  $$ insert into resultado (caso, ok, detalhe) values (c, coalesce(cond, false), d) $$;

-- canais = valores do ar em 17/12/2026 (D1 12/10 min; D2 12/10; D3 6/30, todos rotina por API e desligados)
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 12, intervalo_min = 10 where agente in ('dev1-claude','desenvolvedor-2');
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 6, intervalo_min = 30 where agente = 'desenvolvedor-3';

create or replace function pg_temp.ordem(p_para text, p_tarefa text default 'TSK-20261213-DEV102') returns bigint language sql as $$
  insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em)
  values ('ORD-20261217-' || upper(substr(md5(random()::text), 1, 8)), 'C-' || md5(random()::text), p_para, p_tarefa, 'executar', 'teste', 'painel', 'renato.couto', '-',
          '{}'::jsonb, '{}'::jsonb, 'renato.couto', 'hml_baixo_risco', now() + interval '6 hours') returning id $$;
-- histórico: acionamentos antigos gravados sem passar pelo gatilho (como os 7 do D1 e os 4 do D3 em 17/12)
create or replace function pg_temp.historico(p_agente text, p_n int, p_ha interval) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;   -- só para semear o passado; cada caso que usa vem em transação própria
  insert into pts_hml.acionamentos_central (ordem, agente, resultado, em) select pg_temp.ordem(p_agente), p_agente, 'aceito', now() - p_ha + (g || ' minutes')::interval from generate_series(1, p_n) g;
end $$;
create or replace function pg_temp.abrir(p_ag jsonb, p_t24 jsonb, p_esc jsonb default null, p_horas numeric default 6, p_v text default 'JANELA/2') returns jsonb language sql as $$
  select public.pts_central_janela('abrir', jsonb_build_object('versao', p_v, 'ord', jsonb_build_object('ordem_id', 'ORD-20261217-' || upper(substr(md5(random()::text),1,8))),
    'assinatura', '{}'::jsonb, 'humano', 'renato.couto', 'agentes', p_ag, 'teto24', p_t24, 'escopo', p_esc, 'fim', now() + make_interval(secs => p_horas * 3600))) $$;
create or replace function pg_temp.acionar(p_ordem bigint) returns text language plpgsql as $$
begin
  insert into pts_hml.acionamentos_central (ordem, agente) values (p_ordem, (select para from pts_hml.ordens where id = p_ordem));
  return 'ok';
exception when others then return 'recusado: ' || sqlerrm;
end $$;
create or replace function pg_temp.fechar() returns void language sql as $$ select public.pts_central_janela('encerrar', '{}'::jsonb) $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'escritor_comum') then create role escritor_comum nosuperuser bypassrls; end if; end $$;
grant usage on schema pts_hml to escritor_comum;
grant select, insert, update, delete, truncate on pts_hml.acionamentos_central to escritor_comum;
-- regra de consumo da v5.12 (mesmo texto de _recusa_comprovada do 37eb1c4), como no 10_testes.sql
create function pts_hml._recusa_comprovada(st integer) returns boolean language sql immutable as
  $f$ select coalesce((st between 400 and 499 and st <> 408) or st in (503, 529), false) $f$;
-- J2-30 G-2b (parecer D3 cfd43ba, D3-D09/D10): saldo não volta por UPDATE em dois passos; caminhos legítimos das v5.12/v5.15 passam.
-- A coluna estorno existe a partir da v5.12; aqui criada só para estes casos e removida no fim. Ataques com papel sem superusuário.
alter table pts_hml.acionamentos_central add column estorno text;
create or replace function pg_temp.tenta(sql text) returns text language plpgsql as $$
begin execute sql; return 'passou'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.novo_ac() returns bigint language plpgsql as $$
declare r text; begin r := pg_temp.acionar(pg_temp.ordem('dev1-claude')); if r <> 'ok' then raise exception 'preparo G-2b: %', r; end if;
  return (select max(id) from pts_hml.acionamentos_central); end $$;
create or replace function pg_temp.ujan() returns int language sql as $$ select (pts_hml._central_saldo('dev1-claude')->>'usados_janela')::int $$;
create temp table g2b (k text primary key, v text);
grant all on g2b to escritor_comum;
-- preparo (transação 1): janela com 1, um acionamento concluído 'aceito' 200 com hora gravada
do $$ declare ac bigint;
begin
  update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,teto_24h}', '24') where chave = 'central_politica';
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac();
  update pts_hml.acionamentos_central set resultado = 'aceito', status_http = 200, concluido_em = now() where id = ac;
  insert into g2b values ('ac', ac::text), ('u0', pg_temp.ujan()::text);
end $$;
-- D3-D09 em transações separadas: aceito → pendente (R1) e depois, direto, aceito → falhou 400 (R4)
do $$ declare ac bigint := (select v::bigint from g2b where k = 'ac');
begin
  set local role escritor_comum;
  insert into g2b values ('d09a', pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, status_http = null, concluido_em = null where id = %s', 'pendente', ac)));
  reset role;
end $$;
do $$ declare ac bigint := (select v::bigint from g2b where k = 'ac');
begin
  set local role escritor_comum;
  insert into g2b values ('d09b', pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, status_http = 400 where id = %s', 'falhou', ac)));
  reset role;
end $$;
-- D3-D10 numa transação só: regravar concluido_em = now() (R2) e depois estornar (R4)
do $$ declare ac bigint := (select v::bigint from g2b where k = 'ac');
begin
  set local role escritor_comum;
  insert into g2b values ('d10a', pg_temp.tenta(format('update pts_hml.acionamentos_central set concluido_em = now() where id = %s', ac)));
  insert into g2b values ('d10b', pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s', 'teste g2b', ac)));
  reset role;
end $$;
-- "toque": UPDATE sem mudança na mesma transação (a linha passa a ser desta transação) e depois estorno → recusado (hora antiga)
do $$ declare ac bigint := (select v::bigint from g2b where k = 'ac');
begin
  set local role escritor_comum;
  insert into g2b values ('toque', pg_temp.tenta(format('update pts_hml.acionamentos_central set resposta = resposta where id = %s', ac)) || ' / ' ||
    pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s', 'toque', ac)));
  reset role;
  insert into g2b values ('u1', pg_temp.ujan()::text), ('nova', pg_temp.acionar(pg_temp.ordem('dev1-claude')));
  perform pg_temp.fechar();
end $$;
do $$ declare u0 int := (select v::int from g2b where k = 'u0'); u1 int := (select v::int from g2b where k = 'u1'); d text;
begin
  d := (select v from g2b where k = 'd09a');
  perform pg_temp.ok('J2-30a D09 passo 1: aceito → pendente por UPDATE → recusado', d like 'central: resultado do acionamento não volta a pendente%', d);
  d := (select v from g2b where k = 'd09b');
  perform pg_temp.ok('J2-30b D09 passo 2: aceito → falhou 400 noutra transação → recusado', d like 'central: devolver saldo só%', d);
  d := (select v from g2b where k = 'd10a') || ' / ' || (select v from g2b where k = 'd10b');
  perform pg_temp.ok('J2-30c D10: regravar concluido_em = now() e estornar na mesma transação → os dois recusados', d like 'central: concluido_em do acionamento não muda%/ central: devolver saldo só%', d);
  d := (select v from g2b where k = 'toque');
  perform pg_temp.ok('J2-30d tocar a linha na transação e estornar (hora antiga) → estorno recusado', d like 'passou / central: devolver saldo só%', d);
  perform pg_temp.ok('J2-30e depois dos ataques: janela continua usada (' || u1 || ' de 1) e a próxima é recusada', u1 = u0 and u1 = 1 and (select v from g2b where k = 'nova') like 'recusado: central:%janela%', (select v from g2b where k = 'nova'));
end $$;
-- R3: acionamento antigo 'aceito' SEM hora (como o histórico de 17/12): gravar a hora agora e estornar → recusado
do $$ begin perform pg_temp.historico('dev1-claude', 1, interval '2 hours'); end $$;   -- semeia em transação própria (replica)
do $$ declare ac bigint := (select max(id) from pts_hml.acionamentos_central); e text;
begin
  set local role escritor_comum;
  e := pg_temp.tenta(format('update pts_hml.acionamentos_central set concluido_em = now() where id = %s', ac)) || ' / ' ||
       pg_temp.tenta(format('update pts_hml.acionamentos_central set concluido_em = now(), estorno = %L where id = %s', 'r3', ac));
  reset role;
  perform pg_temp.ok('J2-30f linha concluída sem hora: gravar concluido_em fora de pendente → recusado (sozinho ou com estorno)', e like 'central: concluido_em só é gravado%/ central: concluido_em só é gravado%', e);
end $$;
-- caminhos LEGÍTIMOS (mesma transação), com o papel comum
do $$ declare ac bigint; u0 int; u1 int; e text;   -- v5.12 recusa comprovada: _central_resultado_v511 (pendente → falhou) e depois estorno
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac(); u0 := pg_temp.ujan();
  set local role escritor_comum;
  e := pg_temp.tenta(format('update pts_hml.acionamentos_central set status_http = 500, resposta = %L, concluido_em = now(), resultado = %L where id = %s', 'x', 'falhou', ac)) || ' / ' ||
       pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s and estorno is null', 'recusa HTTP 500 (fila A1)', ac));
  reset role; u1 := pg_temp.ujan(); perform pg_temp.fechar();
  perform pg_temp.ok('J2-30g legítimo v5.12: concluir pendente e estornar na MESMA transação → passa e devolve (' || u0 || ' → ' || u1 || ')', e = 'passou / passou' and u1 = u0 - 1, e);
end $$;
do $$ declare ac bigint; u0 int; u1 int; e text;   -- v5.12/v5.15: 'falhou' + estorno num UPDATE só, a partir de pendente
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac(); u0 := pg_temp.ujan();
  set local role escritor_comum;
  e := pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, concluido_em = now(), estorno = %L where id = %s and resultado = %L', 'falhou', 'nada enviado', ac, 'pendente'));
  reset role; u1 := pg_temp.ujan(); perform pg_temp.fechar();
  perform pg_temp.ok('J2-30h legítimo v5.15: pendente → falhou + estorno num UPDATE → passa e devolve (' || u0 || ' → ' || u1 || ')', e = 'passou' and u1 = u0 - 1, e);
end $$;
do $$ declare ac bigint; u0 int; u1 int; e text := '';   -- o mesmo, com a conclusão dentro de bloco EXCEPTION (subtransação)
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac(); u0 := pg_temp.ujan();
  set local role escritor_comum;
  begin
    update pts_hml.acionamentos_central set status_http = 500, concluido_em = now(), resultado = 'falhou' where id = ac;
  exception when others then e := sqlerrm; end;
  e := e || pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s', 'subtransação', ac));
  reset role; u1 := pg_temp.ujan(); perform pg_temp.fechar();
  perform pg_temp.ok('J2-30i legítimo com subtransação (bloco EXCEPTION) → passa e devolve (' || u0 || ' → ' || u1 || ')', e = 'passou' and u1 = u0 - 1, e);
end $$;
do $$ declare ac bigint; e text;   -- resultado concluído não muda para trás nem dentro da mesma transação
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac();
  set local role escritor_comum;
  e := pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, concluido_em = now() where id = %s', 'aceito', ac)) || ' / ' ||
       pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, concluido_em = null where id = %s', 'pendente', ac));
  reset role; perform pg_temp.fechar();
  perform pg_temp.ok('J2-30j mesmo na transação que concluiu, voltar a pendente → recusado', e like 'passou / central: resultado do acionamento não volta a pendente%', e);
end $$;
-- J2-30k defesa em profundidade (R4): OUTRA transação conclui o acionamento com concluido_em = now() DESTA transação (o valor é
-- livre ao sair de pendente) e confirma; aqui, a hora "bate" mas a linha não é desta transação → estorno recusado. Duas conexões
-- reais (dblink, só no Postgres descartável). Sem a prova de transação (MG4/MG6) a hora sozinha deixaria passar.
create extension if not exists dblink;
do $$ declare ac bigint; u0 int; u1 int; e text; con text := format('host=%s port=%s dbname=%s user=%s',
    split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), current_user);
begin
  perform pg_temp.abrir('{"dev1-claude":1}', '{"dev1-claude":24}'); ac := pg_temp.novo_ac();
  perform pg_temp.fechar();
  insert into g2b values ('k_ac', ac::text);
end $$;
do $$ declare ac bigint := (select v::bigint from g2b where k = 'k_ac'); e text; ok_outra text; con text := format('host=%s port=%s dbname=%s user=%s',
    split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), current_user);
begin
  perform pg_temp.ujan();   -- esta transação já começou: now() fixo
  ok_outra := (select x from dblink(con, format('update pts_hml.acionamentos_central set resultado = %L, status_http = 500, concluido_em = %L::timestamptz where id = %s',
                'falhou', now()::text, ac)) as t(x text));
  set local role escritor_comum;
  e := pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s', 'hora igual, outra transação', ac));
  reset role;
  perform pg_temp.ok('J2-30k outra transação gravou concluido_em = now() desta e confirmou → estorno aqui recusado', ok_outra = 'UPDATE 1'
    and (select concluido_em = now() from pts_hml.acionamentos_central where id = ac) and e like 'central: devolver saldo só%', ok_outra || ' / ' || e);
end $$;
alter table pts_hml.acionamentos_central drop column estorno;

select n, case when ok then 'ok  ' else 'FALHA' end r, caso, case when ok then '' else coalesce(detalhe,'') end from resultado order by n;
drop function pts_hml._recusa_comprovada(integer);
select 'TOTAL ' || count(*) filter (where ok) || '/' || count(*) from resultado;
