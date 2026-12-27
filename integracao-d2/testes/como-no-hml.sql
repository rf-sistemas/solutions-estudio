-- Funções lidas do HML em 27/12/2026 que a bancada do D1 ainda não traz. Só para o laboratório.
CREATE OR REPLACE FUNCTION pts_hml.d6_trava_tarefa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare v text;
begin
  if new.tipo is distinct from 'executar' or new.para is null or new.para not in ('dev1-claude','desenvolvedor-2') then return new; end if;
  -- ocupa a tarefa: com sessão (mesmo vencida, porque a sessão pode estar viva) ou na fila dentro da validade
  if not (new.estado in ('recebida','em_execucao') or (new.estado in ('pendente','acionada') and coalesce(new.expira_em, 'infinity') > now())) then return new; end if;
  -- já ocupava antes desta mudança: andamento normal, sem trava nem custo
  if tg_op = 'UPDATE' then
    if old.tipo = 'executar' and old.para = new.para and old.tarefa = new.tarefa and (old.estado in ('recebida','em_execucao') or new.estado in ('pendente','acionada') and new.expira_em is not distinct from old.expira_em)
       and (old.estado in ('recebida','em_execucao') or (old.estado in ('pendente','acionada') and coalesce(old.expira_em, 'infinity') > now())) then return new; end if;
  end if;
  if tg_op = 'INSERT' then perform 1 from pts_hml.tarefas where id = new.tarefa for key share; end if;
  perform pg_advisory_xact_lock(hashtext('d6-tarefa:' || new.tarefa));   -- dois pedidos ao mesmo tempo: o segundo espera e vê o primeiro
  select o.ordem_id || ' de ' || o.para into v from pts_hml.ordens o
   where o.tarefa = new.tarefa and o.tipo = 'executar' and o.para in ('dev1-claude','desenvolvedor-2') and o.para <> new.para
     and (o.estado in ('recebida','em_execucao') or (o.estado in ('pendente','acionada') and coalesce(o.expira_em, 'infinity') > now())) order by o.id limit 1;
  if v is not null then
    raise exception '%: TAREFA OCUPADA (%) pela ordem %. Espere ela terminar ou cancele-a', case when tg_op = 'INSERT' then 'NÃO EMITIR' else 'NÃO REATIVAR ' || new.ordem_id end, new.tarefa, v using errcode = 'P0001'; end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION pts_hml._jd_precisa(p_agente text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare corte timestamptz; v int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25); r boolean;
begin
  select max(j.encerrada_em) into corte from pts_hml.janelas j join pts_hml.jd_janelas d on d.janela = j.id where d.agente = p_agente and j.motivo_fim like 'sem trabalho%';
  corte := coalesce(corte, '-infinity');
  if exists (select 1 from pts_hml.ordens o where o.para = p_agente and o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao') and (o.expira_em is null or o.expira_em > now())) then return 'ordem em curso'; end if;
  if exists (select 1 from pts_hml.ordens o where o.para = p_agente and o.tipo <> 'controle' and o.estado = 'pendente' and o.ord is not null and o.expira_em > now() + make_interval(mins => v) and greatest(o.criada_em, o.atualizada_em) > corte and not pts_hml._jd_suspensa(o.ordem_id)) then return 'ordem pendente'; end if;
  if p_agente = 'dev1-claude' and to_regclass('joana_memoria.intencoes') is not null then
    execute $q$select exists (select 1 from joana_memoria.intencoes i where i.estado in ('registrada', 'aguardando') and i.em > now() - interval '72 hours' and i.atualizado_em > $1 and to_jsonb(i)->>'suspensa_em' is null and coalesce(i.motivo_codigo, 'sem_janela') in ('sem_janela', 'janela_curta', 'janela', 'teto_24h'))$q$ into r using corte;
    if r then return 'pedido do titular esperando janela'; end if;
  end if;
  -- missão autônoma (27/12): a correção que o D3 pediu também espera janela do D1; sem isso o ciclo da etapa parava na 1ª correção
  if p_agente = 'dev1-claude' and to_regclass('joana_memoria.retornos') is not null then
    execute $q$select exists (select 1 from joana_memoria.retornos x where x.decisao = 'corrigir' and x.estado not in ('feito', 'encerrado') and x.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and x.entrou_em > now() - interval '72 hours' and x.entrou_em > $1)$q$ into r using corte;
    if r then return 'correção do ciclo esperando janela'; end if;
  end if;
  if p_agente = 'desenvolvedor-3' and to_regclass('joana_memoria.retornos') is not null then
    execute $q$select exists (select 1 from joana_memoria.retornos x where x.decisao = 'auditar' and x.estado not in ('feito', 'encerrado') and x.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and x.entrou_em > now() - interval '72 hours' and x.entrou_em > $1)$q$ into r using corte;
    if r then return 'auditoria do ciclo esperando janela'; end if;
  end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION pts_hml.d1_vencida_ciclo()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare o pts_hml.ordens; n int := 0; det text; espera int := coalesce((select intervalo_min from pts_hml.canais where agente = 'dev1-claude'), 10);
begin
  for o in select x.* from pts_hml.ordens x where x.para = 'dev1-claude' and x.tipo <> 'controle' and x.estado in ('recebida', 'em_execucao')
             and least(x.expira_em, (x.ord->>'expira_em')::timestamptz) <= now() - make_interval(mins => espera) order by x.id for update of x skip locked loop
    det := 'ordem ' || o.ordem_id || ' venceu em "' || o.estado || '" sem conclusão; o agente foi liberado e nada foi concluído. Para seguir: cancelar esta (assinado) e emitir outra';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d1vencida:' || o.id, 'd1_ordem_vencida', o.para, o.id, det) on conflict (chave) do nothing;
    n := n + 1;
  end loop;
  return n;
end $function$;
CREATE OR REPLACE FUNCTION joana_memoria._ret_nao_duplicar(p_texto text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  with a as (select joana_memoria._enc_norm(p_texto) n, '\ynao (?:emit(?:ir|a)|cri(?:ar|e)|abr(?:ir|a)|ger(?:ar|e)) (?:uma )?(?:nova|outra) ordem ?[;,.:] ?(?:pois |porque |que )?(?:o d1|a ordem(?: atual)?) (?:ja )?(?:esta|segue) (?:trabalhando|executando|em execucao|em andamento)\y' f)
  select n ~ f and regexp_replace(n, '^.*' || f, '') ~ '^(?: (?:n[ao]s?|em) [a-z]+)?[ .!]*(?:(?:muito |fico )?(?:obrigad[oa]|valeu|ok|certo|no aguardo)[ ,.!]*)*$' and not exists (select 1 from regexp_split_to_table(left(n, (regexp_instr(n, f)) - 1), '[.!;\n]+') s where btrim(s) <> '' and btrim(s) !~ '^(?:(?:joana|oi|ola|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|certo)[, ]*)+$' and (btrim(s) !~ '^(?:evidencia (?:para|da|do|sobre) [^:]{1,60}: (?:as|a central|o registro)|(?:entretanto|porem|contudo),? (?:as [0-9]+h?[0-9a-z]*,?|a central|a resposta|sua resposta)|(?:essa|esta|esse|este) foi [ao]) ' or btrim(s) ~ '\y(?:eu|vou|vamos|irei|iremos|quero|queria|preciso|precisa|precisamos|deve|devem|deveria|favor|pare|parem|parar|para (?:tudo|aqui|o ciclo)|interromp\w*|segur\w*|suspend\w*|suspens\w*|cancel\w*|bloque\w*|encerr\w*|congel\w*|aguard\w*|esper\w*|valid\w*|revis\w*|aprov\w*|homolog\w*|liber\w*|ultima|ciclo|etapa|acab\w*|termin\w*|finaliz\w*|fica por|nao (?:mand|emit|envi|sig|prossig|continu|audit)\w*|mim|comigo|minha|meu|pessoalmente)\y')) and regexp_replace(n, f, ' ', 'g') !~ '\?|\y(?:d3|auditoria|auditar|parecer|pare|parem|parar|par[ae] (?:tudo|aqui|por aqui|isso)|segur\w*|esper\w*|aguard\w*|adi(?:a|e|ar)|cancel\w*|suspen\w*|desist\w*|nunca|nada|antes|ate|ainda|se|caso|quando|nao (?!havia|houve)\w+|mud\w*|troc\w*|alter\w*|quero|queria|precis\w*|autoriz\w*|melhor|interromp\w*|bloque\w*|encerr\w*|congel\w*|parad[oa]s?|dispens\w*|comigo|eu mesm[oa]|minha revisao|somente|apenas|so (?:eu|depois|com)|deix\w*|remov\w*|inclu\w*|acrescent\w*|adicion\w*|tir(?:e|ar))\y' from a $function$;
CREATE OR REPLACE FUNCTION joana_memoria._ret_veto(i joana_memoria.intencoes)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  with v as (select max(l.seq) s from joana_memoria.intencao_leituras l join estudio_joana.eventos e on e.protocolo = l.protocolo and e.seq = l.seq
              where l.protocolo = i.protocolo and l.seq > i.autorizada_seq and l.efeito <> 'nenhum' and (i.finalidade <> 'missao' or l.efeito in ('veto', 'desistencia')) and not (l.efeito = 'duvida' and (joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo) or joana_memoria._ret_nao_duplicar(e.texto))))
  select v.s from v where v.s is not null and not exists (
    select 1 from joana_memoria.intencao_leituras l join estudio_joana.eventos e on e.protocolo = l.protocolo and e.seq = l.seq
     where (l.protocolo = i.protocolo or (joana_memoria._enc_norm(e.texto) ~ ('\ymensagem ' || i.seq || '\y') and exists (select 1 from estudio_joana.pedidos k where k.protocolo = l.protocolo and k.solicitante = i.solicitante and k.projeto = i.projeto) and not exists (select 1 from joana_memoria.intencao_leituras w join estudio_joana.eventos y on y.protocolo = w.protocolo and y.seq = w.seq where w.protocolo = l.protocolo and w.seq > l.seq and w.efeito <> 'nenhum' and not (w.efeito = 'duvida' and joana_memoria._ret_consulta(y.texto, i.titulo || ' ' || i.objetivo))))) and l.seq > v.s and l.efeito = 'nenhum' and joana_memoria._enc_norm(e.texto) ~ '\y(?:prossig|retom)' and joana_memoria._enc_norm(e.texto) !~ '\y(?:nao|nunca|nem|sem)\y'
       and case when joana_memoria._enc_norm(e.texto) ~ '\ymensagem [0-9]+' then joana_memoria._enc_norm(e.texto) ~ ('\ymensagem ' || i.seq || '\y')
                else not exists (select 1 from joana_memoria.intencoes z where z.protocolo = i.protocolo and z.id <> i.id and z.estado <> 'cancelada') end) $function$;
CREATE OR REPLACE FUNCTION pts_hml._jd_escopo(p_agente text, cl jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
  select case when p_agente = 'desenvolvedor-3' then (select jsonb_agg(distinct x.tarefa) from (
      select o.tarefa from pts_hml.ordens o where o.para = p_agente and o.tipo <> 'controle' and o.ord is not null and o.estado in ('pendente', 'acionada', 'recebida', 'em_execucao') and (o.expira_em is null or o.expira_em > now())
      union all select r.tarefa from joana_memoria.retornos r where r.decisao = 'auditar' and r.estado not in ('feito', 'encerrado') and r.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and r.entrou_em > now() - interval '72 hours') x
    join pts_hml.tarefas t on t.id = x.tarefa where jsonb_typeof(cl->'projetos') is distinct from 'array' or cl->'projetos' ? t.projeto) end $function$;
create trigger d6_trava_tarefa before insert on pts_hml.ordens for each row execute function pts_hml.d6_trava_tarefa();
create trigger d6_trava_tarefa_volta_a_viver before update of estado, expira_em, para, tarefa, tipo on pts_hml.ordens for each row execute function pts_hml.d6_trava_tarefa();

-- só para o pacote do D8 (teste D2-20) poder ser instalado na bancada
-- public.pts_central_avisos(p jsonb) md5 9302a21b0c37955eeefbb19caa24ca67
CREATE OR REPLACE FUNCTION public.pts_central_avisos(p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare v_desde timestamptz; v_tipo text := p->>'tipo'; v_lim int; agentes text[] := array['dev1-claude','desenvolvedor-2','desenvolvedor-3'];
begin
  v_desde := case when coalesce(p->>'desde','') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$' then (p->>'desde')::timestamptz else now() - interval '48 hours' end;
  v_desde := greatest(v_desde, now() - interval '7 days');                                  -- no máximo 7 dias
  v_lim := least(greatest(coalesce(case when p->>'limite' ~ '^\d{1,3}$' then (p->>'limite')::int end, 50), 1), 100);
  if v_tipo is not null and v_tipo !~ '^[a-z_]{1,40}$' then return jsonb_build_object('status', 422, 'erro', 'tipo fora do formato'); end if;
  return jsonb_build_object(
    'lido_em', now(), 'desde', v_desde, 'limite', v_lim,
    'total', (select count(*) from pts_hml.alertas a where a.em >= v_desde and (v_tipo is null or a.tipo = v_tipo)),
    'por_tipo', coalesce((select jsonb_object_agg(tipo, n) from (select a.tipo, count(*) n from pts_hml.alertas a where a.em >= v_desde group by 1) x), '{}'::jsonb),
    'decisoes_abertas', (select count(*) from pts_hml.decisoes where decidido_em is null),
    'avisos', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
      select jsonb_build_object(
        'id', a.id, 'tipo', a.tipo, 'em', a.em,
        'agente', case when a.agente = any(agentes) then a.agente end,
        'ordem', (select o.ordem_id from pts_hml.ordens o where o.id = a.ordem and o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$'),
        'resumo', case a.tipo
          when 'pendente_sem_canal' then 'ordem pendente há mais de 30 min com o canal do agente desligado'
          when 'sem_recebida'       then 'ordem acionada sem "recebida" do agente'
          when 'recado_parado'      then 'recado parado na caixa de um agente manual'
          when 'ordem_impedida'     then 'ordem impedida: ver a ordem na central_atividade'
          when 'politica_alterada'  then 'política de acionamento de um agente mudou'
          when 'disparador'         then 'o disparador precisa de decisão humana'
          else 'alerta da Central' end,
        'disparador', case when a.tipo = 'disparador' then (
          select jsonb_strip_nulls(jsonb_build_object(
            'tarefa',     case when d->>'tarefa' ~ '^TSK-\d{8}-[0-9A-Z]{6}$' then d->>'tarefa' end,
            'acao',       case when d->>'acao' in ('pedir_decisao','levar_ao_renato','resolver_impedimento') then d->>'acao' end,
            'etapa',      case when d->>'etapa' ~ '^[a-z0-9-]{1,40}$' then d->>'etapa' end,
            'referencia', case when d->>'referencia' ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then d->>'referencia' end))
          from (select pts_hml._json_seguro(a.detalhe) d) j) end) x
      from pts_hml.alertas a where a.em >= v_desde and (v_tipo is null or a.tipo = v_tipo) order by a.id desc limit v_lim) y), '[]'::jsonb));
end $function$
;
