-- CENTRAL-LIMITES/1 para o painel do D6 (D1, ORD-20261225-95RXBQEK, contrato c7aa5bd). LABORATÓRIO, NÃO APLICADO.
-- Só ACRESCENTA: pts_hml._central_limites() lê os limites que a Central aplica; public.painel_operacional(p) = joana_operacional(p) + "limites", numa chamada só.
-- Não altera joana_operacional, Central, guardas, política, agenda nem canal. SÓ LEITURA: STABLE, sem ciclo, disparo ou escrita. Volta: limites_volta.sql.
-- SEM NÚMERO COPIADO: valor da configuração quando existe; se a chave não existe, o padrão e o número de retomadas saem do texto da própria função instalada.
--   O que não puder ser lido, estiver fora da faixa do contrato ou quebraria a conta da Central sai null. Nunca um número suposto.
-- A única constante nossa é a folga entre a chamada da função e o acionamento: fica em config central_limites, só para esta leitura.
begin;
do $$ begin
  if to_regprocedure('public.joana_operacional(jsonb)') is null then raise exception 'PARAR: falta public.joana_operacional (e8b99c1)'; end if;
  if to_regprocedure('public.painel_operacional(jsonb)') is not null or to_regprocedure('pts_hml._central_limites()') is not null then raise exception 'PARAR: já instalado'; end if;
  if pts_hml.cfg('central_limites') is not null then raise exception 'PARAR: a configuração central_limites já existe'; end if;
end $$;
insert into pts_hml.config (chave, valor) values ('central_limites', '{"folga_acionamento_s": 5}'::jsonb);

-- texto -> inteiro dentro da faixa; qualquer outra coisa = null
create function pts_hml._limite_int(v text, minimo int, maximo int) returns int language sql immutable set search_path = pg_catalog, pg_temp as $f$
  select case when v ~ '^[0-9]{1,6}$' and v::int between minimo and maximo then v::int end $f$;
-- corpo de uma função instalada, sem comentários de linha
create function pts_hml._limite_corpo(f text) returns text language sql stable set search_path = pg_catalog, pg_temp as $f$
  select regexp_replace(p.prosrc, '--[^\n]*', '', 'g') from pg_proc p where p.oid = to_regprocedure(f) $f$;
-- o número capturado por um padrão no corpo; só vale se todas as ocorrências disserem o mesmo
create function pts_hml._limite_no_corpo(corpo text, padrao text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $f$
  select case when count(distinct m[1]) = 1 then min(m[1]) end from regexp_matches(corpo, padrao, 'g') m $f$;
-- agenda "a cada n minutos a partir do minuto a" -> {a, n}. Só as que se repetem igual em toda hora; as outras = null
create function pts_hml._limite_agenda(s text) returns int[] language plpgsql immutable set search_path = pg_catalog, pg_temp as $f$
declare m text[]; a int; n int;
begin
  s := btrim(regexp_replace(s, '\s+', ' ', 'g'));
  if s = '* * * * *' then return array[0, 1]; end if;
  m := regexp_match(s, '^(?:\*|(\d{1,2})-59)/(\d{1,2}) \* \* \* \*$');
  if m is null then return null; end if;
  a := coalesce(m[1]::int, 0); n := m[2]::int;
  if n < 1 or 60 % n <> 0 or a >= n then return null; end if;
  return array[a, n];
end $f$;

create function pts_hml._central_limites() returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $f$
declare ciclo text := _limite_corpo('pts_hml.central_ciclo()'); checar text := _limite_corpo('public.pts_central(text,jsonb)'); recusa text := _limite_corpo('pts_hml._d3_despertar_recusa(bigint)');
  prazo int; excecao boolean; retomadas int; validade int; guarda text; g int; p int; v int; r record; lista jsonb := '[]'::jsonb;
  ag_c int[]; ag_f int[]; n int; d int; folga int; periodo int; apos int;
begin
  -- prazo da sessão: a configuração geral, com a exceção por agente SÓ se o ciclo instalado a usa
  prazo := _limite_int(coalesce(cfg('central_prazo_sessao_min')::text, _limite_no_corpo(ciclo, $r$central_prazo_sessao_min'\)\)::text::int,\s*(\d+)$r$)), 1, 1440);
  if ciclo !~ $r$central_prazo_sessao_min$r$ then prazo := null; end if;
  excecao := to_regprocedure('pts_hml._prazo_agente(text,text,integer)') is not null and ciclo ~ $r$_prazo_agente\(\s*\w+\.para\s*,\s*'prazo_sessao_min'\s*,\s*prazo\s*\)$r$;
  retomadas := _limite_int(_limite_no_corpo(ciclo, 'reacionamentos\s*<\s*(\d+)'), 0, 9);
  -- validade na hora do acionamento: a da cancela (acionar_checar) e, para quem tem guarda própria ligada, também a dela; vale a maior
  validade := _limite_int(coalesce(cfg('central_validade_min_min')::text, _limite_no_corpo(checar, $r$central_validade_min_min'\)\)::text::int,\s*(\d+)$r$)), 0, 1440);
  if checar !~ $r$expira_em\s*<\s*now\(\)\s*\+\s*make_interval\(mins\s*=>\s*coalesce\(\(pts_hml\.cfg\('central_validade_min_min'$r$ then validade := null; end if;
  select pg_get_triggerdef(t.oid) into guarda from pg_trigger t where t.tgrelid = to_regclass('pts_hml.acionamentos_central') and t.tgname = 'd3_despertar_guarda' and t.tgenabled in ('O', 'A');

  for r in select c.agente from canais c order by c.agente loop
    p := prazo;
    if excecao and prazo is not null then   -- a própria função da Central responde; se ela falharia com este valor, não sabemos
      begin execute 'select pts_hml._prazo_agente($1, $2, $3)' into p using r.agente, 'prazo_sessao_min', prazo; p := _limite_int(p::text, 1, 1440); exception when others then p := null; end;
    end if;
    v := validade;
    if position(quote_literal(r.agente) in coalesce(guarda, '')) > 0 then
      g := case when recusa ~ 'expira_em\s*<\s*now\(\)\s*\+\s*make_interval\(mins\s*=>\s*vm\)' then
        _limite_int(coalesce(cfg('d3_despertar')->>'validade_min', _limite_no_corpo(recusa, $r$'validade_min'\)::int,\s*(\d+)$r$)), 0, 1440) end;
      v := case when validade is null or g is null then null else greatest(validade, g) end;   -- greatest() ignoraria o null
    end if;
    lista := lista || jsonb_build_object('agente', r.agente, 'prazo_sessao_min', p, 'retomadas_max', retomadas, 'validade_min_min', v);
  end loop;

  -- ciclo: das agendas que estão no ar. Exatamente uma ativa de cada; senão, null
  begin
    execute $q$select case when count(*) = 1 then min(schedule) end from cron.job j where coalesce((to_jsonb(j)->>'active')::boolean, true) and command ~ 'pts_hml\.central_ciclo\s*\('$q$ into guarda; ag_c := _limite_agenda(guarda);
    execute $q$select case when count(*) = 1 then min(schedule) end from cron.job j where coalesce((to_jsonb(j)->>'active')::boolean, true) and command ~ '/pts/v1/central/ciclo'$q$ into guarda; ag_f := _limite_agenda(guarda);
  exception when others then ag_c := null; ag_f := null; end;
  if ag_c[1] = 0 then periodo := ag_c[2] * 60; end if;   -- o contrato conta passagens alinhadas à hora cheia
  folga := _limite_int(cfg('central_limites')->>'folga_acionamento_s', 0, 3600);
  n := ag_f[2];
  if ag_c is not null and n is not null and ag_c[2] % n = 0 then   -- toda passagem do ciclo cai no mesmo ponto da agenda da função
    d := ((ag_f[1] - ag_c[1]) % n + n) % n; if d = 0 then d := n; end if;   -- no mesmo minuto a função pode sair antes do ciclo: conta a volta seguinte
    apos := d * 60 + folga;
  end if;
  return jsonb_build_object('v', 'CENTRAL-LIMITES/1', 'lido_em', now(), 'ciclo', jsonb_build_object('periodo_s', periodo, 'acionamento_apos_s', apos), 'agentes', lista);
exception when others then return null;   -- limite ilegível nunca derruba a leitura do painel
end $f$;

create function public.painel_operacional(p jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $f$
  select public.joana_operacional(p) || jsonb_build_object('limites', pts_hml._central_limites()) $f$;
comment on function public.painel_operacional(jsonb) is 'JOANA-OPERACIONAL/2 + CENTRAL-LIMITES/1 (D1) para o painel do D6. Só leitura. Volta: limites_volta.sql';
revoke all on function public.painel_operacional(jsonb) from public, anon, authenticated;
revoke all on function pts_hml._central_limites(), pts_hml._limite_int(text, int, int), pts_hml._limite_corpo(text), pts_hml._limite_no_corpo(text, text), pts_hml._limite_agenda(text) from public, anon, authenticated, service_role;
grant execute on function public.painel_operacional(jsonb) to service_role;
commit;
