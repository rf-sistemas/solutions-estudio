-- As 684 escritas reais (só resumos), em conversas do MESMO login, com respostas e contexto perdidos. A repetição vem reescrita SEM NENHUMA palavra em comum: o caso que a v2 deixava passar.
create table joana_op.hist (n serial, ferramenta text, inicio_ms bigint, duracao_ms int, alvo text, sha text, ok int, sinais text, s text[]);
\copy joana_op.hist (ferramenta, inicio_ms, duracao_ms, alvo, sha, ok, sinais) from 'historico-sinais.csv' csv header
update joana_op.hist set s = coalesce((select array_agg(substr(x,1,5) || ':' || rtrim(substr(x,6),'n')) from unnest(string_to_array(sinais,' ')) x where x <> ''), '{}');
-- cliente: segue (manda o último código que viu no alvo) | le (lê a tarefa antes de escrever e manda o código da leitura) | primeira (guarda só o primeiro) | nenhum (nunca manda)
-- perda: a cada k escritas a resposta se perde e a mesma escrita volta reescrita, 40 s ou 'depois' (6 h) mais tarde. contexto: a conversa esquece todos os códigos junto. A volta tardia chega na ordem real, entre outras escritas
create function joana_op.replay(conversas int, cliente text, perda int, contexto boolean, depois interval, out pretendidas int, out gravadas int, out duplicadas int, out faltando int, out a_mais int, out max_seguidas int) language plpgsql as $$
declare h record; u uuid := gen_random_uuid(); v jsonb; q int; k text; a text[]; dist text[]; primeiro text; begin
  create temp table if not exists mem (d int, alvo text, cod text[], primary key (d, alvo)); truncate mem; create temp table if not exists orig (n int primary key, cod text, vezes int); truncate orig; create temp table if not exists visto (d int, cod text); truncate visto;   -- visto: o que cada conversa já recebeu em listas; some junto com o contexto
  pretendidas := 0; a_mais := 0; max_seguidas := 0;
  for h in select * from (select n, ferramenta, alvo, sha, s, duracao_ms, to_timestamp(inicio_ms / 1000.0) t, false volta from joana_op.hist where ok = 1
      union all select n, ferramenta, alvo, sha || 'r', array(select 'z' || x from unnest(s) x), duracao_ms, to_timestamp(inicio_ms / 1000.0) + depois, true from joana_op.hist where ok = 1 and perda > 0 and n % perda = 0) z order by t, n, volta loop
    if not h.volta then pretendidas := pretendidas + 1; end if;
    if h.volta and contexto then delete from mem m where m.d = h.n % conversas + 1; delete from visto m where m.d = h.n % conversas + 1; end if;
    if h.volta then select cod into primeiro from orig where n = h.n; continue when exists (select 1 from visto m where m.d = h.n % conversas + 1 and m.cod = primeiro); end if;   -- a lista já tinha mostrado: não repete
    a := case when cliente = 'nenhum' then '{}' when cliente = 'le' then joana_op.ultimas(u, array[h.alvo]) else coalesce((select cod from mem m where m.d = h.n % conversas + 1 and m.alvo = h.alvo), '{}') end; dist := '{}'; q := 0;
    if cliente = 'le' then insert into visto select h.n % conversas + 1, e->>'codigo' from jsonb_array_elements(joana_op.fila(u, array[h.alvo], array[0::bigint])->'operacoes') e; if h.volta and exists (select 1 from visto m where m.d = h.n % conversas + 1 and m.cod = primeiro) then continue; end if; end if;
    loop v := joana_op.abrir(u, h.ferramenta, array[h.alvo], h.sha, h.s, null, null, a, dist, null, null, h.t + make_interval(secs => q)); exit when v->>'veredito' = 'executar' or q > 20;
      insert into visto select h.n % conversas + 1, e->>'codigo' from jsonb_array_elements(v->'operacoes') e;
      if h.volta then   -- o modelo compara: se a dela está na lista, não reenvia
        exit when exists (select 1 from jsonb_array_elements(v->'operacoes') e where e->>'codigo' = primeiro); end if;
      q := q + 1; a := array(select jsonb_array_elements_text(v->'ultima')); dist := dist || array(select jsonb_array_elements_text(v->'parecidas')); end loop;
    a_mais := a_mais + q; max_seguidas := greatest(max_seguidas, q); k := v->>'codigo';
    if v->>'veredito' = 'executar' then perform joana_op.gravar_nota((v->>'operacao')::bigint, h.sha, false, h.t + make_interval(secs => q)); insert into orig values (h.n, k, 1) on conflict (n) do update set vezes = orig.vezes + 1; a := array[k];
    else a := array(select jsonb_array_elements_text(v->'ultima')); end if;
    if h.volta or not (perda > 0 and h.n % perda = 0) then insert into mem values (h.n % conversas + 1, h.alvo, a) on conflict on constraint mem_pkey do update set cod = case when cliente = 'primeira' then mem.cod else excluded.cod end; end if;
  end loop;
  select sum(vezes), sum(vezes - 1) into gravadas, duplicadas from orig; faltando := pretendidas - (select count(*) from orig); end $$;
