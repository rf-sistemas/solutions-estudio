-- Estado operacional da Central para a Joana, numa leitura só (D1 · TSK-20261223-PYGHAP · v2 da ORD-20261225-J56Z8VQY). LABORATÓRIO, NÃO APLICADO.
-- SÓ LEITURA: STABLE (o Postgres recusa INSERT/UPDATE/DELETE); o único EXECUTE tem texto fixo (a prova do ritmo, só se instalado). Só service_role executa.
-- PROJEÇÃO FECHADA (A-1): nunca sai texto de ordem, envelope, assinatura, token ou URL de canal. Todo campo livre (detalhe de fase, nota, bloqueio, motivo, decisão) passa por
--   _joana_limpar, versão SQL do limparTexto do D3; detalhe de alerta é OMITIDO; nomes (ramo, finalidade, autor) passam por _joana_nome. A Edge aplica o limparTexto original por cima.
-- CURSOR (I-1/I-2): sem margem de tempo. Cada linha guarda a transação que a gravou (xmin). A varredura fixa, na 1ª página, a foto do banco: entrega em páginas, da mais antiga para a
--   mais nova, tudo o que essa foto vê; a varredura seguinte começa na transação mais antiga que ainda estava aberta. Gravação confirmada tarde aparece depois; o preço é poder repetir
--   linha (tirar por "id"). Vale porque ordem_atividade e eventos só recebem linhas novas (gatilhos de imutabilidade; o conferir.sql confere).
-- "pode_emitir_agora" usa as MESMAS contas da Central e NÃO confere tarefa nem finalidade: quem decide é a Central, na emissão.
-- Volta: joana_operacional_volta.sql.
begin;
do $$ begin
  if to_regprocedure('public.joana_operacional(jsonb)') is not null or to_regprocedure('pts_hml._joana_limpar(text,int)') is not null then raise exception 'PARAR: joana_operacional já existe'; end if;
  if to_regprocedure('pts_hml._central_politica(text)') is null or to_regclass('pts_hml.janelas') is null or to_regclass('pts_hml.acionamentos_central') is null then
    raise exception 'PARAR: a Central (JANELA/2) não está instalada neste banco'; end if;
end $$;

-- Versão SQL do limparTexto (protecao-dados.ts @916b55f). Pode tirar a mais, nunca a menos (LT-01 compara as duas). O corte é antes E depois; palavra partida pelo corte de entrada sai.
create function pts_hml._joana_limpar(v text, n int) returns text language plpgsql immutable set search_path = pg_catalog, pg_temp as $f$
declare t text; r text; m constant text := '[removido]'; pats constant text[] := array[
  '(?i)[a-z][a-z0-9+.-]{1,20}://\S*', '(?i)www\.\S+', '[^\s@]+@[^\s@]+\.[^\s@]+',
  '(?i)([a-z0-9-]+\.)+(co|com|io|net|org|br|app|dev|cloud|ai|so|sh|xyz|me|in|run|site|link|pt|gov|edu|local|internal|lan|corp|test)(?![a-z0-9_])\S*', '(?i)localhost\S*',
  '(?i)([a-z0-9-]+\.)+(?!(ts|mts|js|mjs|sql|json|html|txt|py|yml|yaml|toml|lock)/)[a-z][a-z0-9-]{1,62}(:[0-9]{1,5})?/\S*',
  '(?i)(?<![a-z0-9])(rtn|trg|trig)_[0-9a-z_-]{3,}\S*|routines?/\S*',
  '(?i)\[[0-9a-f:.]*::?[0-9a-f:.]*\]\S*|(?<![a-z0-9_:])([0-9a-f]{1,4}:)*[0-9a-f]{0,4}::\S*', '[0-9]{1,3}(\.[0-9]{1,3}){3}(?![0-9])\S*',
  '(?i)(\S*[^a-zà-öø-ÿ\s]|(?<!\S))(token|api[_-]?key|key|secret|senha|password|passwd|bearer|authorization|cookie|jwt|segredo|credencial|credenciais|credencia|cofre|pat|basic|pwd)s?(?![a-zà-öø-ÿ])\S*(\s+(privad[ao]s?|secret[ao]s?|de\s+acesso|da\s+api|api))?((\s*[:=]\s*|\s+)(bearer|basic|token)(?![a-z0-9_]))?(\s*[:=]\s*|\s+)?\S*',
  '\S*[a-z0-9](Token|Key|Secret|Senha|Password|Chave|Segredo)s?(?![A-Za-z0-9_])\S*((\s*[:=]\s*|\s+)\S*)?',
  '(?i)(\S*[^a-zà-öø-ÿ\s]|(?<!\S))chaves?(?![a-zà-öø-ÿ])\S*(\s*[:=]\s*\S*|[_\s-]+(privad[ao]s?|secret[ao]s?|de\s+acesso|da\s+api|api)(?![a-z0-9_])(\s*[:=]\s*|\s+)?\S*)',
  '(?i)(\S*[^a-zà-öø-ÿ\s]|(?<!\S))chaves?[^a-zà-öø-ÿ\s]\S*[:=]\s*\S*',
  '[A-Z0-9_]*CHAVE[A-Z0-9_]*(?![A-Za-z0-9_])(\s*[:=]\s*|\s+)\S*', '-{3,}\s*(BEGIN|END)(?![A-Za-z0-9_]).*|(PRIVATE|PUBLIC)\s+KEY\S*(\s+\S+)?',
  '(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+)\s+\S*', '(AKIA|ASIA)[0-9A-Z]{12,}',
  '(?<![A-Za-z0-9])(sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[abprs]|xapp|eyJ|sbp|sb_secret|sb_publishable|npm|AIza|ya29)[-_A-Za-z0-9.]{6,}', '[A-Za-z0-9+/=_-]{24,}'];
begin
  if v is null then return null; end if;
  t := regexp_replace(normalize(left(v, 2000), NFKC), '[\u0001-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]', ' ', 'g');
  if length(v) > 2000 then t := regexp_replace(t, '\S+$', ''); end if;
  foreach r in array pats loop t := regexp_replace(t, r, m, 'g'); end loop;
  t := btrim(regexp_replace(t, '\s+', ' ', 'g'));
  foreach r in array pats loop if replace(t, m, ' ') ~ r then return m; end if; end loop;   -- a retirada montou um padrão novo
  return nullif(left(t, n), '');
end $f$;
-- Nome técnico (ramo, repositório, finalidade, autor, tipo): só letras, números e . _ / -, sem trecho longo, identificador, endereço ou palavra de segredo. Fora disso: [removido].
create function pts_hml._joana_nome(v text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $f$
  select case when v is null then null
    when v ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$' and v !~ '[^._/-]{21,}' and v !~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}'
      and v !~ '(^|[/._-])(sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[abprs]|xapp|eyJ|sbp|sb_secret|npm|AIza|ya29)[-_]'
      and pts_hml._joana_limpar(regexp_replace(v, '[-_/]', ' ', 'g'), 200) = btrim(regexp_replace(regexp_replace(v, '[-_/]', ' ', 'g'), '\s+', ' ', 'g')) then v
    else '[removido]' end $f$;
-- xmin (32 bits) da linha -> número completo da transação, contado a partir da foto atual
create function pts_hml._joana_xid(x xid, atual bigint) returns bigint language sql immutable set search_path = pg_catalog, pg_temp as $f$
  select atual - ((atual - x::text::bigint) & 4294967295) $f$;

create function public.joana_operacional(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare
  tarefas text[]; j pts_hml.janelas; r jsonb; ritmo boolean := false; prova jsonb := '{}'::jsonb; a text; v boolean;
  foto pg_snapshot := pg_current_snapshot(); ux bigint := pg_snapshot_xmax(foto)::text::bigint; agora_us bigint := (extract(epoch from now()) * 1000000)::bigint;
  c text[]; h bigint; t_us bigint; hn bigint; x bigint; tn bigint; f bigint; fd boolean; e_us bigint; e_tar text; e_seq int; ed boolean; ini boolean := false;
  avisos jsonb := '[]'::jsonb; d timestamptz; fases jsonb; eventos jsonb; entregas jsonb; nf bigint; ne bigint; ult record; cursor_novo text; mais boolean; ab_v boolean; ab_id bigint; lf constant int := 80; le constant int := 60; la constant int := 40;
begin
  if p ? 'cursor' and p ? 'desde' then raise exception 'use cursor OU desde, não os dois' using errcode = '22023'; end if;
  if p ? 'cursor' then
    c := regexp_match(p->>'cursor', '^JO2~(\d{0,18})~(\d{1,18})~(\d{0,18})~(\d{0,18})~(\d{0,18})~(\d{0,18})~([01])~(\d{0,18})~((?:TSK-\d{8}-[0-9A-Z]{6})?)~(\d{0,9})~([01])$');
    if c is null then raise exception 'cursor inválido: use o texto exato da leitura anterior, ou "desde"' using errcode = '22023'; end if;
    h := nullif(c[1], '')::bigint; t_us := c[2]::bigint; hn := nullif(c[3], '')::bigint; x := nullif(c[4], '')::bigint; tn := nullif(c[5], '')::bigint; f := nullif(c[6], '')::bigint; fd := c[7] = '1';
    e_us := nullif(c[8], '')::bigint; e_tar := nullif(c[9], ''); e_seq := nullif(c[10], '')::int; ed := c[11] = '1';
    if (hn is null) <> (x is null) or (hn is null) <> (tn is null) or (e_us is null) <> (e_tar is null) or (e_us is null) <> (e_seq is null) or (hn is null and (fd or ed or f is not null or e_us is not null)) or hn > x or h > hn then
      raise exception 'cursor inválido: partes que não combinam' using errcode = '22023'; end if;
    if greatest(h, hn, x) > ux or greatest(t_us, tn) > agora_us + 60000000 then   -- cursor de outro banco, de antes de uma restauração, ou adulterado
      avisos := avisos || jsonb_build_object('tipo', 'cursor_futuro', 'texto', 'O cursor está à frente deste banco (restauração ou cópia errada). Ele foi ignorado e a leitura recomeçou em 48 h; confira o que for mais antigo com pts_tarefa.');
      h := null; t_us := agora_us - 172800000000; hn := null; x := null; tn := null; f := null; fd := false; e_us := null; e_tar := null; e_seq := null; ed := false;
    end if;
  else
    begin d := (p->>'desde')::timestamptz; exception when others then raise exception 'desde inválido' using errcode = '22023'; end;
    if d is null then d := now() - interval '2 hours';
      avisos := avisos || jsonb_build_object('tipo', 'reinicio', 'texto', 'Leitura sem cursor: só as últimas 2 h. Para recuperar um intervalo maior, chame com desde (até 48 h) e siga os cursores.');
    elsif d > now() + interval '1 minute' then d := now() - interval '48 hours';
      avisos := avisos || jsonb_build_object('tipo', 'desde_futuro', 'texto', 'O desde está no futuro: foi ignorado e a leitura recomeçou em 48 h.');
    elsif d < now() - interval '48 hours' then
      avisos := avisos || jsonb_build_object('tipo', 'limite_48h', 'pedido', d, 'lido_desde', now() - interval '48 hours', 'texto', 'Só 48 h são lidas a partir de desde. O intervalo entre pedido e lido_desde NÃO foi lido: confira com pts_tarefa ou central_atividade.');
      d := now() - interval '48 hours';
    end if;
    t_us := (extract(epoch from d) * 1000000)::bigint; fd := false; ed := false;
  end if;
  if hn is null then ini := true; hn := pg_snapshot_xmin(foto)::text::bigint; x := ux; tn := agora_us; end if;   -- começa uma varredura: a foto fica fixa até a última página
  if jsonb_typeof(coalesce(p->'tarefas', '[]')) <> 'array' or jsonb_array_length(coalesce(p->'tarefas', '[]')) > 5 then
    raise exception 'tarefas: lista de até 5 códigos' using errcode = '22023'; end if;
  select coalesce(array_agg(z), '{}') into tarefas from jsonb_array_elements_text(coalesce(p->'tarefas', '[]')) z where z ~ '^TSK-[0-9]{8}-[A-Z0-9]{5,8}$';
  if p ? 'abertas_apos' then c := regexp_match(p->>'abertas_apos', '^([01])-(\d{1,18})$'); if c is null then raise exception 'abertas_apos inválido' using errcode = '22023'; end if; ab_v := c[1] = '1'; ab_id := c[2]::bigint; end if;
  select * into j from janelas where encerrada_em is null and fim > now() order by id desc limit 1;
  ritmo := to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is not null and pts_hml.cfg('d1_intervalo_por_conclusao') = 'true'::jsonb;
  if ritmo then   -- a mesma prova de conclusão do ritmo pós-piloto (ad4908c); sem ele instalado e ligado, ninguém fica dispensado do intervalo
    for a in select agente from canais loop execute 'select pts_hml.d1_sessao_encerrada($1)' into v using a; prova := prova || jsonb_build_object(a, coalesce(v, false)); end loop;
  end if;

  -- novidades: da mais antiga para a mais nova; o cursor só anda sobre o que saiu nesta resposta
  if not fd then
    with q as materialized (select a.*, o.ordem_id codigo, o.para, o.tarefa, o.tipo, o.texto, o.estado, count(*) over () total from ordem_atividade a join ordens o on o.id = a.ordem
        where pts_hml._joana_xid(a.xmin, ux) < x and (pts_hml._joana_xid(a.xmin, ux) >= h or a.em > to_timestamp(0) + t_us * interval '1 microsecond') and a.id > coalesce(f, 0) order by a.id limit lf)
    select jsonb_agg(jsonb_build_object('id', q.id, 'codigo', q.codigo, 'para', q.para, 'tarefa', q.tarefa, 'fase', q.fase, 'por', pts_hml._joana_nome(q.por), 'em', q.em,
        'detalhe', case when q.fase in ('emitida', 'retomada', 'reaberta') then null else pts_hml._joana_limpar(q.detalhe, 300) end) order by q.id),
      jsonb_agg(jsonb_build_object('id', q.id, 'codigo', q.codigo, 'para', q.para, 'tarefa', q.tarefa, 'tipo', q.tipo, 'em', q.em, 'finalidade', pts_hml._joana_nome(substring(q.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]')),
        'entrega', (select jsonb_build_object('repo', pts_hml._joana_nome(m[1]), 'ramo', case when m[2] = 'entrega/' || lower(q.codigo) then m[2] else pts_hml._joana_nome(m[2]) end, 'commit', m[3])
          from regexp_matches(q.detalhe, '(?n)^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$') m limit 1),
        'conclusao_do_proprio_agente', exists (select 1 from canais c where c.agente = q.para and c.emissor = q.por)) order by q.id) filter (where q.fase = 'conclusao' and q.estado = 'concluida'),
      max(q.id), coalesce(max(q.total), 0) into fases, entregas, f, nf from q;
    nf := greatest(nf - lf, 0); fd := nf = 0;
  end if;
  if not ed then
    with q as materialized (select e.*, count(*) over () total from pts_hml.eventos e
        where pts_hml._joana_xid(e.xmin, ux) < x and (pts_hml._joana_xid(e.xmin, ux) >= h or e.gravado_em > to_timestamp(0) + t_us * interval '1 microsecond')
          and (e_us is null or (e.gravado_em, e.tarefa collate "C", e.seq) > (to_timestamp(0) + e_us * interval '1 microsecond', e_tar collate "C", e_seq)) order by e.gravado_em, e.tarefa collate "C", e.seq limit le)
    select jsonb_agg(jsonb_build_object('id', q.tarefa || '#' || q.seq, 'tarefa', q.tarefa, 'seq', q.seq, 'tipo', q.tipo, 'por', pts_hml._joana_nome(q.por), 'gravado_em', q.gravado_em, 'estado', pts_hml._joana_nome(q.dados->>'estado'),
        'texto', pts_hml._joana_limpar(coalesce(q.dados->>'texto', q.dados->>'obs'), 300)) order by q.gravado_em, q.tarefa collate "C", q.seq), coalesce(max(q.total), 0) into eventos, ne from q;
    if jsonb_array_length(eventos) > 0 then
      select z->>'tarefa' tarefa, (z->>'seq')::int seq, (extract(epoch from (z->>'gravado_em')::timestamptz) * 1000000)::bigint us into ult from (select eventos->-1 z) y; e_us := ult.us; e_tar := ult.tarefa; e_seq := ult.seq; end if;
    ne := greatest(ne - le, 0); ed := ne = 0;
  end if;
  mais := not (fd and ed);
  cursor_novo := case when mais then concat_ws('~', 'JO2', coalesce(h::text, ''), t_us, hn, x, tn, coalesce(f::text, ''), fd::int, coalesce(e_us::text, ''), coalesce(e_tar, ''), coalesce(e_seq::text, ''), ed::int)
    else 'JO2~' || hn || '~' || tn || '~~~~~0~~~~0' end;
  if mais then avisos := avisos || jsonb_build_object('tipo', 'ha_mais', 'texto', 'Há mais novidades: chame de novo com este cursor agora, até ha_mais = false.'); end if;
  if hn < x then avisos := avisos || jsonb_build_object('tipo', 'gravacao_em_curso', 'texto', 'Havia gravação em curso no banco. Nada se perde: o que confirmar depois virá na próxima varredura, junto com linhas já vistas (tire as repetidas pelo id).'); end if;

  with ag as (
    select c.agente, c.ativo, c.tipo, c.intervalo_min, c.limite_dia, pts_hml._central_saldo(c.agente) sal,
      (select max(x.em) from acionamentos_central x where x.agente = c.agente) ult,
      (select x.resultado from acionamentos_central x where x.agente = c.agente order by x.em desc, x.id desc limit 1) ult_res,
      (select array_agg(o.ordem_id order by o.id) from ordens o where o.para = c.agente and o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao')) curso,
      coalesce((prova->>c.agente)::boolean, false) conclusao_ok
    from canais c
  ), mot as (
    select g.*, case when g.ult is not null then g.ult + make_interval(mins => g.intervalo_min) end livre_em,
      case
        when not coalesce((g.sal->>'pode')::boolean, false) then coalesce(pts_hml._joana_limpar(g.sal->>'detalhe', 300), 'a Central não aciona: ' || coalesce(pts_hml._joana_nome(g.sal->>'motivo'), '?'))
        when not g.ativo then 'canal inativo: a ordem fica para a rotina do próprio agente'
        when g.curso is not null then 'agente com ordem em curso: ' || array_to_string(g.curso, ', ')
        when g.ult is not null and g.ult > now() - make_interval(mins => g.intervalo_min) and not g.conclusao_ok
          then 'intervalo do canal até ' || to_char((g.ult + make_interval(mins => g.intervalo_min)) at time zone 'America/Bahia', 'HH24:MI') || ' (Bahia)'
      end motivo from ag g
  ), abe as materialized (
    select o.id, o.estado, o.criada_em, coalesce(o.expira_em <= now(), false) vencida from ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'acionada', 'recebida', 'em_execucao', 'impedida')
  ), pg as materialized (
    select b.id, b.vencida, jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tarefa', o.tarefa, 'tipo', o.tipo, 'finalidade', pts_hml._joana_nome(substring(o.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]')),
        'estado', o.estado, 'criada_em', o.criada_em, 'expira_em', o.expira_em, 'vencida', b.vencida,
        'ultima_fase', (select jsonb_build_object('fase', a.fase, 'em', a.em, 'por', pts_hml._joana_nome(a.por)) from ordem_atividade a where a.ordem = o.id order by a.id desc limit 1)) x
      from abe b join ordens o on o.id = b.id where ab_id is null or (b.vencida, b.id) > (ab_v, ab_id) order by b.vencida, b.id limit la
  )
  select jsonb_build_object('v', 'JOANA-OPERACIONAL/2', 'lido_em', now(), 'cursor', cursor_novo, 'ha_mais', mais,
    'continuidade', jsonb_build_object('inicio_de_varredura', ini, 'restam', jsonb_build_object('fases', coalesce(nf, 0), 'eventos', coalesce(ne, 0)), 'avisos', avisos),
    'como_usar', 'Guarde o "cursor" e mande-o igual na próxima leitura; só troque o guardado depois de receber a resposta. ha_mais=true: chame de novo já. Resposta perdida: repita o cursor antigo. Linha repetida: descarte pelo "id". pode_emitir_agora vale para o agente (saldo, ocupação, intervalo); tarefa, finalidade e assinatura são conferidas pela Central na emissão.',
    'janela', case when j.id is null then null else jsonb_build_object('ordem', j.ordem_id, 'inicio', j.inicio, 'fim', j.fim,
        'minutos_restantes', floor(extract(epoch from j.fim - now()) / 60)::int, 'agentes', (select jsonb_object_agg(k.key, k.value) from jsonb_each(j.agentes) k where k.key in (select agente from canais) and jsonb_typeof(k.value) = 'number'), 'tarefas_no_escopo', case when j.escopo is null then null else jsonb_array_length(j.escopo) end) end,
    'ritmo_pos_piloto', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' when ritmo then 'ligado' else 'instalado, desligado' end,
    'agentes', (select coalesce(jsonb_agg(jsonb_build_object('agente', m.agente, 'pode_emitir_agora', m.motivo is null,
        'motivo', coalesce(m.motivo, case when m.conclusao_ok then 'livre: a última sessão terminou com conclusão comprovada' else 'livre' end),
        'nao_verificado', jsonb_build_array('escopo da tarefa na janela', 'finalidade já ocupada (S20)', 'assinatura e validade da ordem'),
        'canal', jsonb_build_object('ativo', m.ativo, 'tipo', m.tipo, 'intervalo_min', m.intervalo_min, 'limite_dia', m.limite_dia),
        'saldo', jsonb_build_object('bloqueado', m.sal->'bloqueado', 'max_janela', m.sal->'max_janela', 'teto_24h', m.sal->'teto_24h', 'usados_24h', m.sal->'usados_24h',
          'janela', m.sal->'janela', 'quantidade_janela', m.sal->'quantidade_janela', 'usados_janela', m.sal->'usados_janela', 'saldo', m.sal->'saldo'),
        'acionamentos', jsonb_build_object('ultimo_em', m.ult, 'ultimo_resultado', pts_hml._joana_nome(m.ult_res), 'intervalo_livre_em', m.livre_em),
        'em_curso', to_jsonb(m.curso)) order by m.agente), '[]') from mot m),
    'ordens_abertas', coalesce(ab.itens, '[]'), 'ordens_abertas_resumo', jsonb_build_object('total', ab.total, 'vencidas', ab.vencidas, 'impedidas', ab.impedidas, 'mais_antiga_em', ab.antiga, 'exibidas', coalesce(jsonb_array_length(ab.itens), 0),
      'ha_mais', ab.restam > la, 'abertas_apos', case when ab.restam > la then ab.prox end, 'ordem', 'primeiro as dentro da validade, depois as vencidas; em cada grupo, da mais antiga para a mais nova. Sem limite de idade.'),
    'novidades', jsonb_build_object(
      'fases', coalesce(fases, '[]'), 'eventos', coalesce(eventos, '[]'), 'entregas_confirmadas', coalesce(entregas, '[]')),
    'tarefas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'projeto', pts_hml._joana_nome(t.projeto), 'estado', pts_hml._joana_nome(t.estado), 'seq', t.seq, 'executor', pts_hml._joana_nome(t.executor), 'revisor', pts_hml._joana_nome(t.revisor), 'bloqueio', pts_hml._joana_limpar(t.bloqueio, 120),
        'no_escopo_da_janela', case when j.id is null then null else j.escopo is null or j.escopo ? t.id end,
        'chaves_ocupadas', case when to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then null else (select coalesce(jsonb_agg(jsonb_build_object('codigo', q.codigo, 'para', q.para, 'finalidade', pts_hml._joana_nome(q.finalidade), 'situacao', q.categoria) order by q.id), '[]')
          from pts_hml.d4_fila_classificada(now()) q where q.tarefa = t.id and q.categoria in ('pendente_valida', 'em_andamento', 'duplicada', 'sem_validade_legado', 'impedida')) end,
        'atualizado_em', t.atualizado_em, 'ultimos_eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq', e.seq, 'tipo', e.tipo, 'por', pts_hml._joana_nome(e.por), 'gravado_em', e.gravado_em, 'estado', pts_hml._joana_nome(e.dados->>'estado'),
          'texto', pts_hml._joana_limpar(coalesce(e.dados->>'texto', e.dados->>'obs'), 300)) order by e.seq desc), '[]') from (select * from eventos x where x.tarefa = t.id order by x.seq desc limit 5) e)) order by t.id), '[]')
      from tarefas t where t.id = any (tarefas)),
    'decisoes_pendentes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tarefa', d.tarefa, 'motivo', pts_hml._joana_nome(d.motivo), 'criado_em', d.criado_em, 'detalhe', pts_hml._joana_limpar(d.detalhe, 200)) order by d.id), '[]')
      from decisoes d where d.decidido_em is null),
    'alertas_24h', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'tipo', pts_hml._joana_nome(a.tipo), 'agente', pts_hml._joana_nome(a.agente), 'em', a.em, 'ordem', (select o.ordem_id from ordens o where o.id = a.ordem)) order by a.em desc, a.id desc), '[]')
      from (select * from alertas where em > now() - interval '24 hours' order by em desc, id desc limit 20) a),
    'alertas_24h_total', (select count(*) from alertas where em > now() - interval '24 hours'),
    -- o que o Renato conferia à mão para a Joana: cada item com ok; nada aqui muda estado
    'protecoes', jsonb_build_array(
      jsonb_build_object('item', 'S20: 4 gatilhos de proteção ativos', 'ok', (select count(*) = 4 from pg_trigger where tgname in ('d4_projeto_auditar', 'd4_projeto_entrega', 'd4_ordem_unica', 'd4_ordem_unica_volta_a_viver') and tgenabled = 'O')),
      jsonb_build_object('item', 'S20: nenhuma chave com duas ordens ativas', 'ok', case when to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then null else
        not exists (select 1 from pts_hml.d4_fila_classificada(now()) where categoria in ('pendente_valida', 'em_andamento', 'duplicada', 'sem_validade_legado') group by chave having count(*) > 1) end),
      jsonb_build_object('item', 'Guardas da JANELA/2 e do piloto ativas', 'ok', (select count(*) = 2 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname in ('acionamento_guarda', 'd3_despertar_guarda') and tgenabled = 'O')),
      jsonb_build_object('item', 'C-8 instalado e desligado', 'ok', case when to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is null then null else pts_hml.cfg('c8_estados_central') is distinct from 'true'::jsonb end),
      jsonb_build_object('item', 'D3: canal ativo e emissor válido (R-1)', 'ok', exists (select 1 from canais c join emissores e on e.id = c.emissor where c.agente = 'desenvolvedor-3' and c.ativo and e.ativo and coalesce(e.expira_em > now() + interval '24 hours', true)),
        'emissor_expira_em', (select e.expira_em from canais c join emissores e on e.id = c.emissor where c.agente = 'desenvolvedor-3')),
      jsonb_build_object('item', 'D1: canal ativo e emissor válido', 'ok', exists (select 1 from canais c join emissores e on e.id = c.emissor where c.agente = 'dev1-claude' and c.ativo and e.ativo and coalesce(e.expira_em > now() + interval '24 hours', true))),
      jsonb_build_object('item', 'Piloto do D3 (d3_despertar)', 'ok', coalesce((pts_hml.cfg('d3_despertar')->>'ativo')::boolean, false)),
      jsonb_build_object('item', 'Ritmo pós-piloto (ad4908c)', 'ok', ritmo, 'estado', case when to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then 'não instalado' when ritmo then 'ligado' else 'desligado' end))
  ) into r
  from (select (select count(*) from abe) total, (select count(*) from abe where vencida) vencidas, (select count(*) from abe where estado = 'impedida') impedidas, (select min(criada_em) from abe) antiga,
      (select count(*) from abe where ab_id is null or (vencida, id) > (ab_v, ab_id)) restam, (select jsonb_agg(pg.x order by pg.vencida, pg.id) from pg) itens, (select pg.vencida::int || '-' || pg.id from pg order by pg.vencida desc, pg.id desc limit 1) prox) ab;
  return r;
end $$;
comment on function public.joana_operacional(jsonb) is 'JOANA-OPERACIONAL/2 (D1): leitura consolidada e fechada da Central para a Joana. Só leitura. Volta: joana_operacional_volta.sql';
revoke all on function public.joana_operacional(jsonb) from public, anon, authenticated;
revoke all on function pts_hml._joana_limpar(text, int), pts_hml._joana_nome(text), pts_hml._joana_xid(xid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.joana_operacional(jsonb) to service_role;
commit;
