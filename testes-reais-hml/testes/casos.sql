-- Situações plantadas para a A8. Uma linha por fato: 'ac <http>' = acionamento da Central; '<fase> <por> <sessao> [detalhe]' = registro na ordem.
-- H1/H2 = execuções do GitHub; A/B = duas sessões reais. O que se espera foi escrito antes de rodar, a partir da regra e não da consulta.
create schema pts_hml;
create table pts_hml.ordens (id bigserial primary key, ordem_id text, para text default 'dev1-claude', estado text default 'x', tipo text default 'executar', criada_em timestamptz default now() - interval '2 hours', expira_em timestamptz);
create table pts_hml.ordem_atividade (id bigserial primary key, ordem bigint, fase text, por text, sessao text, detalhe text, em timestamptz);
create table pts_hml.acionamentos_central (id bigserial primary key, ordem bigint, status_http int, em timestamptz);
create table esperado (ordem_id text, veredito text, porque text);
create function caso(p_id text, p_quer text, p_porque text, p_min int, variadic p_fatos text[]) returns void language plpgsql as $$
declare o bigint; x text; p text[]; t timestamptz := now() - make_interval(mins => p_min); s text; d text;
begin
  insert into pts_hml.ordens (ordem_id) values (p_id) returning id into o; insert into esperado values (p_id, p_quer, p_porque);
  foreach x in array p_fatos loop p := string_to_array(x, ' '); t := t + interval '1 second';
    if p[1] = 'ac' then insert into pts_hml.acionamentos_central (ordem, status_http, em) values (o, p[2]::int, t); continue; end if;
    s := nullif(p[3], '-'); d := array_to_string(p[4:], ' ');
    s := replace(replace(s, 'H1', 'https://github.com/x/y/actions/runs/111'), 'H2', 'https://github.com/x/y/actions/runs/222');
    s := case s when 'A' then '5791cc39-e21a-54d8-a213-77ab49cf0b4d' when 'B' then '0b1f7d52-3c4e-4a8b-9f60-1d2e3f4a5b6c' else s end;
    d := replace(replace(d, '#A', 'sessão 5791cc39-e21a-54d8-a213-77ab49cf0b4d'), '#B', 'sessão 0b1f7d52-3c4e-4a8b-9f60-1d2e3f4a5b6c');
    insert into pts_hml.ordem_atividade (ordem, fase, por, sessao, detalhe, em) values (o, p[1], case p[2] when 'ag' then 'dev1-claude' else p[2] end, s, d, t);
  end loop; end $$;

-- nova ponte do D1 (7f3291a): a sessão real vem no campo em todas as fases
select caso('N1', 'ok', 'uma sessão, um acionamento', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'execucao ag A', 'conclusao ag A');
select caso('N2', 'ok', 'retomada em que só a segunda sessão trabalhou', 60, 'ac 200', 'retomada central -', 'ac 200', 'recebida ag B', 'sessao_iniciada ag B', 'conclusao ag B');
select caso('N3', 'SESSÃO A MAIS', 'C-1: retomada e as duas sessões trabalharam', 60, 'ac 200', 'retomada central -', 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'recebida ag B', 'sessao_iniciada ag B');
select caso('N4', 'ok', 'impedida, reaberta com assinatura, outra sessão concluiu', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'impedimento ag A', 'retomada joana -', 'ac 200', 'recebida ag B', 'sessao_iniciada ag B', 'conclusao ag B');
select caso('N5', 'SESSÃO A MAIS', 'depois da reabertura, a sessão antiga e a nova trabalharam', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'impedimento ag A', 'retomada joana -', 'ac 200', 'recebida ag B', 'sessao_iniciada ag B', 'execucao ag A');
select caso('N6', 'SESSÃO A MAIS', 'outra sessão trabalhou depois do impedimento, SEM reabertura', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'impedimento ag A', 'sessao_iniciada ag B', 'conclusao ag B');
select caso('N7', 'SESSÃO A MAIS', 'a segunda sessão não registrou início, só a conclusão', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'conclusao ag B');
select caso('N8', 'ok', 'a mesma sessão registrou início duas vezes', 60, 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'sessao_iniciada ag A', 'conclusao ag A');
select caso('N9', 'ok', 'session_X e cse_X são a mesma sessão', 60, 'ac 200', 'recebida ag session_019f95wXyZ', 'sessao_iniciada ag cse_019f95wXyZ', 'conclusao ag session_019f95wXyZ');
-- ponte de hoje: o campo traz a execução do GitHub
select caso('H1', 'SESSÃO A MAIS', 'C-2: duas sessões na MESMA execução do GitHub', 60, 'ac 200', 'retomada central -', 'ac 200', 'sessao_iniciada ag H1 #A', 'sessao_iniciada ag H1 #B');
select caso('H2', 'ok', 'C-2: a mesma sessão em execuções diferentes', 60, 'ac 200', 'recebida ag H1 #A', 'sessao_iniciada ag H1 #A', 'sessao_iniciada ag H2 #A', 'conclusao ag H2 #A');
select caso('H3', 'conferir: sessão não identificada', 'início sem dizer a sessão', 60, 'ac 200', 'recebida ag H1 #A', 'sessao_iniciada ag H1');
select caso('H4', 'conferir: sessão não identificada', 'recebida sem sessão: o registro é igual quer uma ou duas sessões tenham trabalhado', 60, 'ac 200', 'retomada central -', 'ac 200', 'recebida ag H1', 'sessao_iniciada ag H2 #B', 'conclusao ag H2 #B');
select caso('H5', 'conferir: sessão não identificada', 'só o número da execução no campo não é sessão', 60, 'ac 200', 'recebida ag 49339969067', 'sessao_iniciada ag 49339969067', 'recebida ag 49340524448', 'sessao_iniciada ag 49340524448');
select caso('H6', 'conferir: sessão não identificada', 'gha-número também é execução', 60, 'ac 200', 'recebida ag gha-49339969067', 'conclusao ag gha-49339969067');
-- acionamento
select caso('A1', 'ACIONADA A MAIS', 'dois aceitos sem retomada', 60, 'ac 200', 'ac 200', 'recebida ag A', 'sessao_iniciada ag A');
select caso('A2', 'ok', 'falhou, foi retomada e deu certo', 60, 'ac 503', 'retomada central -', 'ac 200', 'recebida ag A', 'sessao_iniciada ag A', 'conclusao ag A');
select caso('A3', 'sem acionamento aceito', 'canal falhou e ninguém trabalhou', 60, 'ac 503');
select caso('A4', 'aceita sem sessão', 'aceita há uma hora e ninguém registrou nada', 60, 'ac 200');
select caso('A5', 'acionada, aguardando a sessão', 'aceita há cinco minutos', 5, 'ac 200');
select caso('A6', 'conferir: sessão sem acionamento registrado', 'houve sessão e a Central não registrou acionamento', 60, 'recebida ag A', 'sessao_iniciada ag A', 'conclusao ag A');
select caso('A7', 'ACIONADA A MAIS', 'três aceitos com uma retomada', 60, 'ac 200', 'retomada central -', 'ac 200', 'ac 200', 'recebida ag A', 'sessao_iniciada ag A');
