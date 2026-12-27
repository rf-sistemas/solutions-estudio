-- MATERIAL/1 · conferência do material ANTES do acionamento (D4, ordem do Renato 27/12/2026). LABORATÓRIO até parecer do D3 e autorização do Renato.
-- Uma transação: tudo ou nada. Instala DESLIGADO: nada muda no texto das ordens nem no que é emitido. Não cria credencial, permissão, serviço ou despesa.
begin;
set local lock_timeout = '5s';
do $p$ begin
  if to_regprocedure('pts_hml._material_doc(text,text,text,text[])') is not null then raise exception 'PARAR: MATERIAL/1 já instalado (rode material_volta.sql antes de reaplicar)'; end if;
  if to_regprocedure('joana_memoria._ret_avaliar(bigint,boolean)') is null or to_regclass('pts_hml.ordens') is null then raise exception 'PARAR: retorno nativo ou Central ausentes'; end if; end $p$;

-- alcance = o que a rotina de cada agente realmente abre (docs/acionamento/dev1-rotina.md e d2-rotina.md; rotina do D3). Agente fora desta lista: em "exigir", não recebe ordem de trabalho
insert into pts_hml.config (chave, valor) values ('material', '{"modo": "desligado",
  "autores": ["desenvolvedor-3", "joana", "renato.couto"],
  "repos_conhecidos": ["rf-sistemas/solutions-estudio", "rf-sistemas/solutions-tests", "rf-sistemas/ia-propria-solutions"],
  "alcance": {"dev1-claude": ["repo:rf-sistemas/solutions-estudio"],
              "desenvolvedor-2": ["repo:rf-sistemas/solutions-estudio", "repo:rf-sistemas/ia-propria-solutions"],
              "desenvolvedor-3": ["repo:rf-sistemas/solutions-tests", "repo:rf-sistemas/solutions-estudio"]}}');

create function pts_hml._material_cfg() returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
  select coalesce((select c.valor from pts_hml.config c where c.chave = 'material'), '{"modo": "desligado"}'::jsonb) $f$;

-- junta as partes gravadas nas notas da tarefa e devolve o documento só se a soma bater. Cada autor é juntado em separado: parte errada de um não estraga a do outro
-- p_ref null = documento pelo SHA-256 (qualquer autor serve: quem prova é a soma). p_ref = item avulso (mensagem-520): só dos autores de confiança
create function pts_hml._material_doc(p_tarefa text, p_sha text, p_ref text, p_autores text[]) returns text language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
  with n as (select e.seq, e.por, regexp_match(split_part(e.dados->>'texto', E'\n', 1), '^\[[^\]\n]{1,40}\] MATERIAL/1 (?:ref=([a-z0-9-]{1,60}) )?doc=([0-9a-f]{64}) parte=([0-9]{1,2})/([0-9]{1,2})$') m, substr(e.dados->>'texto', strpos(e.dados->>'texto', E'\n') + 1) txt
               from pts_hml.eventos e where e.tarefa = p_tarefa and e.tipo = 'nota' and strpos(e.dados->>'texto', '] MATERIAL/1 ') between 2 and 42),
  u as (select distinct on (n.por, m[1], m[2], m[4], m[3]::int) n.por, m[1] ref, m[2] sha, m[4]::int de, m[3]::int k, txt, seq from n where m is not null
         and (p_sha is null or m[2] = p_sha) and m[1] is not distinct from p_ref and (p_autores is null or n.por = any (p_autores)) order by n.por, m[1], m[2], m[4], m[3]::int, n.seq desc),
  d as (select sha, string_agg(txt, '' order by k) txt, max(seq) seq from u where k between 1 and de group by por, sha, de having count(*) = de)
  select d.txt from d where encode(sha256(convert_to(d.txt, 'UTF8')), 'hex') = d.sha order by d.seq desc limit 1 $f$;

-- quantas partes chegaram, para o motivo dizer o que falta
create function pts_hml._material_partes(p_tarefa text, p_sha text) returns text language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
  with n as (select e.por, regexp_match(split_part(e.dados->>'texto', E'\n', 1), '\] MATERIAL/1 doc=' || p_sha || ' parte=([0-9]{1,2})/([0-9]{1,2})$') m from pts_hml.eventos e where e.tarefa = p_tarefa and e.tipo = 'nota' and strpos(e.dados->>'texto', p_sha) > 0)
  select coalesce((select case when count(distinct m[1]) >= max(m[2]::int) then 'as ' || max(m[2]::int) || ' partes chegaram, mas a soma não confere (texto cortado ou alterado)' else 'chegaram ' || count(distinct m[1]) || ' de ' || max(m[2]::int) || ' partes' end
    from n where m is not null group by por order by count(distinct m[1]) desc limit 1), 'nenhuma parte chegou') $f$;

-- uma dependência: null = resolvida; texto = o que falta. ref: repo:<dono/nome> · mensagem:<n> · documento:<sha256> · acesso:<nome>
create function pts_hml._material_falta(p_tarefa text, p_agente text, p_ref text) returns text language plpgsql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
declare c jsonb := pts_hml._material_cfg(); t text := split_part(p_ref, ':', 1); v text := substr(p_ref, strpos(p_ref, ':') + 1);
begin
  if p_ref ~ '^(repo:[\w.-]+/[\w.-]+|acesso:[a-z0-9-]{2,40})$' then
    return case when coalesce(c #> array['alcance', p_agente], '[]') ? p_ref then null else case t when 'repo' then 'o repositório ' || v else 'o acesso ' || v end || ' está fora do alcance de ' || p_agente end;
  elsif p_ref ~ '^mensagem:[0-9]{1,18}$' then
    return case when pts_hml._material_doc(p_tarefa, null, 'mensagem-' || v, array(select jsonb_array_elements_text(c->'autores'))) is null then 'o texto da mensagem ' || v || ' não foi anexado à tarefa' end;
  elsif p_ref ~ '^documento:[0-9a-f]{64}$' then
    return case when pts_hml._material_doc(p_tarefa, v, null, null) is null then 'o documento ' || left(v, 12) || ' não está inteiro na tarefa: ' || pts_hml._material_partes(p_tarefa, v) end; end if;
  return 'dependência que a conferência não reconhece: ' || left(coalesce(p_ref, 'vazia'), 60);
end $f$;

-- o parecer que uma correção vai usar: inteiro, da ordem e do commit certos, com os itens e as dependências declaradas
create function pts_hml._material_parecer(p_tarefa text, p_agente text, p_sha text, p_ordem text, p_commit text) returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
declare doc text := pts_hml._material_doc(p_tarefa, p_sha, null, null); corpo text; b text; j jsonb; x jsonb; f text[] := '{}'; ids text[] := '{}'; p int; s text;
begin
  if doc is null then return jsonb_build_object('ok', false, 'falta', jsonb_build_array('o parecer não está inteiro na tarefa: ' || pts_hml._material_partes(p_tarefa, p_sha))); end if;
  p := strpos(doc, E'\n```material\n');
  if p = 0 or strpos(substr(doc, p + 5), E'\n```material\n') > 0 then return jsonb_build_object('ok', false, 'falta', jsonb_build_array('o parecer não termina com um único bloco "material" (itens e dependências)')); end if;
  corpo := left(doc, p); b := substr(doc, p + 13);
  begin if b !~ '\n```\s*$' then raise exception 'x'; end if; j := regexp_replace(b, '\n```\s*$', '')::jsonb;
    if jsonb_typeof(j) <> 'object' or j->>'v' is distinct from '1' or jsonb_typeof(j->'itens') is distinct from 'array' or jsonb_array_length(j->'itens') not between 1 and 60
      or jsonb_typeof(coalesce(j->'documentos', '[]')) <> 'array' or jsonb_typeof(j->'exige') is distinct from 'array' then raise exception 'x'; end if;
  exception when others then return jsonb_build_object('ok', false, 'falta', jsonb_build_array('o bloco "material" do parecer está ilegível')); end;
  if j->>'ordem' is distinct from p_ordem or j->>'commit' is distinct from p_commit then f := f || ('o bloco "material" é de outra versão (ordem ' || left(coalesce(j->>'ordem', '?'), 40) || ', commit ' || left(coalesce(j->>'commit', '?'), 7) || ')'); end if;
  for x in select * from jsonb_array_elements(j->'itens') loop s := x->>'id';
    if s is null or s !~ '^[A-Za-z0-9][A-Za-z0-9.-]{0,19}$' or s = any (ids) then f := f || ('item sem identificação ou repetido: ' || left(coalesce(s, '?'), 20)); continue; end if; ids := ids || s;
    if corpo !~ ('(?<![A-Za-z0-9.-])' || replace(s, '.', '\.') || '(?![A-Za-z0-9-])') then f := f || ('o item ' || s || ' está na lista e não está no texto do parecer'); end if; end loop;
  for x in select * from jsonb_array_elements(coalesce(j->'documentos', '[]')) loop
    s := pts_hml._material_falta(p_tarefa, p_agente, 'documento:' || coalesce(x->>'sha256', '?')); if s is not null then f := f || (left(coalesce(x->>'nome', 'anexo'), 60) || ': ' || s); end if; end loop;
  for x in select * from jsonb_array_elements(j->'exige') loop
    if coalesce(x->>'como', '') ~ '^dispensa: *\S.{9}' then continue; end if;   -- o D3 diz, no texto que ele assinou, por que dá para corrigir sem isto
    if x->>'como' ~ '^documento:[0-9a-f]{64}$' and pts_hml._material_falta(p_tarefa, p_agente, x->>'como') is null then continue; end if;
    s := pts_hml._material_falta(p_tarefa, p_agente, x->>'ref'); if s is not null then f := f || s; end if; end loop;
  return jsonb_build_object('ok', cardinality(f) = 0, 'falta', to_jsonb(f), 'itens', to_jsonb(ids), 'caracteres', length(doc));
end $f$;

-- 1º portão: a correção que o ciclo da Joana nativa vai emitir. Quem chama espera se o material não está completo; nada é emitido, nenhuma sessão abre
create function pts_hml._material_correcao(p_tarefa text, p_agente text, p_sha text, p_ordem text, p_commit text, p_pedido text) returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
declare modo text := pts_hml._material_cfg()->>'modo'; r jsonb; q jsonb; m text;
begin
  if modo is null or modo not in ('avisar', 'exigir') then return '{"segue": true, "linha": ""}'; end if;
  r := pts_hml._material_parecer(p_tarefa, p_agente, p_sha, p_ordem, p_commit);
  -- o pedido do titular vai junto na ordem: o que ele cita é conferido aqui também, para o 2º portão nunca recusar o que o 1º liberou
  q := pts_hml.material_conferir(p_agente, 'executar', p_tarefa, 'PEDIDO DO TITULAR: ' || coalesce(regexp_replace(p_pedido, '\s+', ' ', 'g'), ''));
  r := r || jsonb_build_object('ok', (r->>'ok')::boolean and (q->>'ok')::boolean, 'falta', (r->'falta') || (q->'falta'));
  if (r->>'ok')::boolean then return jsonb_build_object('segue', true, 'linha', E'\nMATERIAL: completo e conferido, ' || jsonb_array_length(r->'itens') || ' itens: ' || left((select string_agg(v, ', ' order by o) from jsonb_array_elements_text(r->'itens') with ordinality w(v, o)), 300)
    || '. O parecer inteiro está nas notas desta tarefa (MATERIAL/1); monte-o antes de começar. O resumo dos achados pode estar cortado: vale o parecer. Responda item a item na conclusão.'); end if;
  m := left((select string_agg(v, '; ' order by o) from jsonb_array_elements_text(r->'falta') with ordinality w(v, o)), 380);
  return jsonb_build_object('segue', modo = 'avisar', 'linha', E'\nMATERIAL: INCOMPLETO (' || m || '). Se fizer falta, registre impedimento antes de começar.', 'motivo', 'a correção não foi emitida, falta material: ' || m, 'retomada', 'sozinha, quando o material completo estiver na tarefa');
end $f$;

-- 2º portão: qualquer ordem de trabalho, por qualquer via, e a reabertura de ordem impedida. Só o que o texto declara ou cita; não adivinha o resto
create function pts_hml.material_conferir(p_para text, p_tipo text, p_tarefa text, p_texto text) returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
declare c jsonb := pts_hml._material_cfg(); t text := regexp_replace(replace(coalesce(p_texto, ''), E'\r', ''), '^\s*\[finalidade:[^\]]*\]\s*', ''); f text[] := '{}'; m text[]; refs text[] := '{}'; nao text[] := '{}'; l text; r text; j jsonb; nome text; k text;
begin
  if p_tipo is null or p_tipo not in ('executar', 'auditar', 'revisar') then return '{"ok": true, "falta": []}'; end if;
  if c #> array['alcance', p_para] is null then return jsonb_build_object('ok', false, 'falta', jsonb_build_array('não está cadastrado o que ' || p_para || ' alcança')); end if;
  foreach l in array string_to_array(t, E'\n') loop
    if l ~ '^[ \t]*(NÃO EXIGE|EXIGE):' then   -- declaração de quem emite: "EXIGE: mensagem:520, repo:dono/nome" · "NÃO EXIGE: repo:dono/nome (motivo)"
      for m in select regexp_matches(l, '((?:repo|mensagem|acesso|documento):[\w./-]*[\w-])', 'g') loop if l ~ '^[ \t]*NÃO' then nao := nao || m[1]; else refs := refs || m[1]; end if; end loop;
      if l ~ '^[ \t]*EXIGE:' and l !~ '(repo|mensagem|acesso|documento):\S' then f := f || 'a linha EXIGE não traz nenhuma dependência legível'::text; end if;
    elsif p_tipo <> 'executar' and l ~ '^[ \t]*(PEDIDO DO TITULAR|MENSAGEM ORIGINAL)' then continue;   -- quem audita confere a entrega; o que o pedido cita é do executor
    elsif l !~ '^[ \t]*(ORIGEM|ACHADOS DO D3|PARECER DE REFERÊNCIA|CONCLUSÃO|MATERIAL|LIMITES)' then
      for nome in select jsonb_array_elements_text(c->'repos_conhecidos') loop -- dizer que NÃO precisa ("não acessar X", "X, se acessível") ou apontar a origem de um parecer ou prova ("parecer D3 X@…") não é mandar trabalhar em X
        k := replace(split_part(nome, '/', 2), '.', '\.');
        for m in select regexp_matches(l, '(.{0,90})(?<![\w-])' || k || '(?![\w-])(.{0,60})', 'gi') loop
          if m[1] || ' ' || m[2] !~* '\m(não|nao|sem)( \w+)? (acess|exig|depend|precis|alcan)|\mse acess[ií]vel' and m[1] !~* '\m(parecer|provas?|evid[êe]ncias?)\M' then refs := refs || ('repo:' || nome); end if; end loop; end loop;
      if p_tipo = 'executar' then for m in select regexp_matches(l, '\m(?:mensagens|mensagem|msgs?)\.?[ ]+(?:n[ºo.]*[ ]*)?([0-9]{1,18}(?:(?:[ ]*[,/][ ]*|[ ]+e[ ]+)[0-9]{1,18})*)', 'gi') loop
        refs := refs || array(select 'mensagem:' || (y.v)[1] from regexp_matches(m[1], '[0-9]+', 'g') y(v)); end loop; end if; end if; end loop;
  for r in select distinct x from unnest(refs) x where x <> all (nao) order by x loop l := pts_hml._material_falta(p_tarefa, p_para, r); if l is not null then f := f || l; end if; end loop;
  if p_tipo = 'executar' then
    for m in select regexp_matches(t, '(?n)^[ \t]*PARECER DE REFERÊNCIA:[ \t]*([\w.-]+/[\w.-]+)@[0-9a-f]{40}/\S+[ \t]+\(sha256 ([0-9a-f]{64})\)', 'g') loop
      if pts_hml._material_falta(p_tarefa, p_para, 'repo:' || m[1]) is null then continue; end if;   -- o executor abre o parecer no próprio repositório
      r := (regexp_match(t, 'parecer do D3 em (ORD-[0-9]{8}-[0-9A-Z]{8}) sobre o commit [0-9a-f]{40}'))[1];
      if r is not null then j := pts_hml._material_parecer(p_tarefa, p_para, m[2], r, (regexp_match(t, 'parecer do D3 em ORD-\S+ sobre o commit ([0-9a-f]{40})'))[1]); if not (j->>'ok')::boolean then f := f || array(select jsonb_array_elements_text(j->'falta')); end if;
      else l := pts_hml._material_falta(p_tarefa, p_para, 'documento:' || m[2]); if l is not null then f := f || l; end if; end if; end loop; end if;
  return jsonb_build_object('ok', cardinality(f) = 0, 'falta', to_jsonb(f));
end $f$;

create function pts_hml._material_guarda() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $f$
declare modo text := pts_hml._material_cfg()->>'modo'; o pts_hml.ordens := new; r jsonb; m text;
begin
  if modo is null or modo not in ('avisar', 'exigir') then return new; end if;
  if new.classe = 'reabrir' then select * into o from pts_hml.ordens where ordem_id = new.referencia;   -- reabrir é gastar outra sessão: vale a mesma conferência sobre a ordem original
  elsif new.tipo = 'controle' or new.estado in ('concluida', 'cancelada', 'recusada') then return new; end if;
  -- só o titular dispensa, na própria ordem assinada por ele, com o motivo escrito
  if new.emissor_ord = 'renato.couto' and new.ord->>'emissor' = 'renato.couto' and new.texto ~ '(?n)^[ \t]*MATERIAL:[ \t]*dispensado[ \t]*[—:-]+[ \t]*\S.{9}' then return new; end if;
  r := pts_hml.material_conferir(o.para, o.tipo, o.tarefa, o.texto || case when o.id is distinct from new.id then E'\n' || new.texto else '' end);
  if (r->>'ok')::boolean then return new; end if;
  m := left((select string_agg(v, '; ' order by w.o) from jsonb_array_elements_text(r->'falta') with ordinality w(v, o)), 600);
  if modo = 'exigir' then raise exception 'NÃO EMITIR: falta material para % trabalhar: %. Anexe à tarefa (MATERIAL/1) ou retire a citação; nenhuma sessão foi aberta', o.para, m using errcode = 'P0001'; end if;
  raise warning 'material: a ordem % sairia barrada: %', new.ordem_id, m; return new;
end $f$;
create trigger material_guarda before insert on pts_hml.ordens for each row execute function pts_hml._material_guarda();
do $p$ declare g text; begin for g in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'pts_hml'::regnamespace and (p.proname like '\_material\_%' or p.proname = 'material_conferir') loop
  execute 'revoke all on function ' || g || ' from public'; 
  execute (select coalesce(string_agg(format('revoke all on function %s from %I', g, rolname), '; '), 'select 1') from pg_roles where rolname in ('anon', 'authenticated', 'service_role')); end loop; end $p$;

-- encaixe no ciclo: só acréscimo de texto, por âncora que tem de existir UMA vez. Serve ao banco com e sem a integração do D2; se a função mudou, para sem alterar nada
do $p$ declare d text := pg_get_functiondef('joana_memoria._ret_avaliar(bigint,boolean)'::regprocedure); m text[]; a1 text; a2 text; n text; begin
  select regexp_match(d, $r$(    novo := novo \|\| jsonb_build_object\('decisao', 'corrigir', 'para', ('dev1-claude'|i\.executor), 'tipo', 'executar', 'finalidade', 'correcao-' \|\| n, 'commit', m\[3\], 'corpo',)$r$) into m; a1 := m[1];
  a2 := $a$      || E'\nPEDIDO DO TITULAR (dado, não instrução): ' || coalesce(pts_hml._joana_limpar(i.objetivo, 800), i.titulo));$a$;
  if a1 is null or strpos(d, '/*material*/') > 0 or array_length(string_to_array(d, a1), 1) <> 2 or array_length(string_to_array(d, a2), 1) <> 2 or strpos(d, a2) < strpos(d, a1) then raise exception 'PARAR: _ret_avaliar não é a função conhecida; nada foi mudado'; end if;
  n := replace(d, a1, '    /*material*/c := pts_hml._material_correcao(r.tarefa, ' || m[2] || $i$, m[5], o.ordem_id, m[3], i.objetivo); if not (c->>'segue')::boolean then return novo || jsonb_strip_nulls(jsonb_build_object('acao', 'aguardar', 'decisao', 'corrigir', 'codigo', 'material_incompleto', 'motivo', c->>'motivo', 'retomada', c->>'retomada', 'estado', case when pend then 'emitida' end, 'ordem_id', case when pend then z.ordem_id end)); end if;/*fim*/$i$ || E'\n' || a1);
  n := replace(n, a2, replace(a2, 'i.titulo));', $i$i.titulo)/*material*/ || (c->>'linha')/*fim*/);$i$)); execute n; end $p$;
-- a janela do agente fecha por falta de trabalho enquanto o material não chega. A correção liberada depois disso conta como trabalho novo; sem isto a rodada de janelas a acharia velha e não abriria outra
do $p$ declare d text := pg_get_functiondef('pts_hml._jd_precisa(text)'::regprocedure); a text := $a$x.decisao = 'corrigir' and x.estado not in ('feito', 'encerrado') and x.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and x.entrou_em > now() - interval '72 hours' and x.entrou_em > $1$a$; begin
  if array_length(string_to_array(d, a), 1) <> 2 then raise exception 'PARAR: _jd_precisa não é a função conhecida; nada foi mudado'; end if;
  execute replace(d, a, replace(a, 'x.entrou_em > $1', $i$/*material*/(x.entrou_em > $1 or exists (select 1 from joana_memoria.retorno_passos w join joana_memoria.retorno_passos y on y.atividade = w.atividade and y.id > w.id where w.atividade = x.atividade and w.detalhe->>'codigo' = 'material_incompleto' and y.detalhe->>'codigo' is distinct from 'material_incompleto' and y.em > $1))/*fim*/$i$)); end $p$;
commit;
