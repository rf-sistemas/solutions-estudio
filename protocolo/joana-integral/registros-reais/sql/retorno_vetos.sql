-- V-1 e parte de banco da V-2 (parecer D3 d9f3e1f), sobre o retorno nativo (f47eb85). D1, 26/12/2026, TSK-20261225-WR6XAD. LABORATÓRIO; no HML só com autorização.
-- É a correção ensaiada pelo D3 (sugestao/ciclo.sql), sem mudança de regra, com guardas de instalação: só muda _ret_consulta e _ret_veto e cria _ret_nao_duplicar.
--   V-1a "não emitir nova/outra ordem" + "o D1 já está trabalhando", e nada mais que segure, pergunte ou mude o pedido: não segura a auditoria.
--   V-1b código de tarefa/ordem numa pergunta de andamento vale como "o pedido" (não vira dúvida).
--   V-2  "prossiga com o pedido da mensagem N" vale de OUTRA conversa do MESMO titular no MESMO projeto, só com o número certo.
-- Não liga, não desliga e não muda o ciclo; tetos, janelas, permissões e Central intocados. Volta: retorno_vetos_volta.sql.
begin;
do $$ begin
  if to_regprocedure('public.joana_retorno(text,jsonb)') is null then raise exception 'PARAR: retorno nativo não instalado'; end if;
  if to_regprocedure('joana_memoria._ret_nao_duplicar(text)') is not null then raise exception 'PARAR: já aplicada (retorno_vetos)'; end if;
end $$;
-- R-1 (parecer D3 d42ffb8, aplicar.mjs) + D1: frase de relato antes dela só passa se não trouxer instrução de parar, reservar ou mudar (eu/vou/pare/valido/revisão/comigo/ciclo…)
-- V-1a: a mensagem só diz para não DUPLICAR a ordem que já está com o D1? Forma fechada: "não emitir nova/outra ordem" junto de "o D1 já está trabalhando", e nada mais que segure, pergunte ou mude o pedido
create function joana_memoria._ret_nao_duplicar(p_texto text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $f$
  with a as (select joana_memoria._enc_norm(p_texto) n, '\ynao (?:emit(?:ir|a)|cri(?:ar|e)|abr(?:ir|a)|ger(?:ar|e)) (?:uma )?(?:nova|outra) ordem ?[;,.:] ?(?:pois |porque |que )?(?:o d1|a ordem(?: atual)?) (?:ja )?(?:esta|segue) (?:trabalhando|executando|em execucao|em andamento)\y' f)
  select n ~ f and regexp_replace(n, '^.*' || f, '') ~ '^(?: (?:n[ao]s?|em) [a-z]+)?[ .!]*(?:(?:muito |fico )?(?:obrigad[oa]|valeu|ok|certo|no aguardo)[ ,.!]*)*$' and not exists (select 1 from regexp_split_to_table(left(n, (regexp_instr(n, f)) - 1), '[.!;\n]+') s where btrim(s) <> '' and btrim(s) !~ '^(?:(?:joana|oi|ola|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|certo)[, ]*)+$' and (btrim(s) !~ '^(?:evidencia (?:para|da|do|sobre) [^:]{1,60}: (?:as|a central|o registro)|(?:entretanto|porem|contudo),? (?:as [0-9]+h?[0-9a-z]*,?|a central|a resposta|sua resposta)|(?:essa|esta|esse|este) foi [ao]) ' or btrim(s) ~ '\y(?:eu|vou|vamos|irei|iremos|quero|queria|preciso|precisa|precisamos|deve|devem|deveria|favor|pare|parem|parar|para (?:tudo|aqui|o ciclo)|interromp\w*|segur\w*|suspend\w*|suspens\w*|cancel\w*|bloque\w*|encerr\w*|congel\w*|aguard\w*|esper\w*|valid\w*|revis\w*|aprov\w*|homolog\w*|liber\w*|ultima|ciclo|etapa|acab\w*|termin\w*|finaliz\w*|fica por|nao (?:mand|emit|envi|sig|prossig|continu|audit)\w*|mim|comigo|minha|meu|pessoalmente)\y')) and regexp_replace(n, f, ' ', 'g') !~ '\?|\y(?:d3|auditoria|auditar|parecer|pare|parem|parar|par[ae] (?:tudo|aqui|por aqui|isso)|segur\w*|esper\w*|aguard\w*|adi(?:a|e|ar)|cancel\w*|suspen\w*|desist\w*|nunca|nada|antes|ate|ainda|se|caso|quando|nao (?!havia|houve)\w+|mud\w*|troc\w*|alter\w*|quero|queria|precis\w*|autoriz\w*|melhor|interromp\w*|bloque\w*|encerr\w*|congel\w*|parad[oa]s?|dispens\w*|comigo|eu mesm[oa]|minha revisao|somente|apenas|so (?:eu|depois|com)|deix\w*|remov\w*|inclu\w*|acrescent\w*|adicion\w*|tir(?:e|ar))\y' from a $f$;
revoke all on function joana_memoria._ret_nao_duplicar(text) from public;
do $$ declare d text; de text; begin
  -- V-1b: citar o código da tarefa ou da ordem numa pergunta de andamento é o mesmo que dizer "o pedido"
  d := pg_get_functiondef('joana_memoria._ret_consulta(text,text)'::regprocedure); de := 'n text := joana_memoria._enc_norm(p_texto);';
  if position(de in d) = 0 then raise exception 'PARAR: âncora 1'; end if;
  execute replace(d, de, $r$n text := regexp_replace(joana_memoria._enc_norm(p_texto), '\y(?:tsk-[0-9]{8}-[0-9a-z]{6}|ord-[0-9]{8}-[0-9a-z]{8})\y', 'pedido', 'g');$r$);
  d := pg_get_functiondef('joana_memoria._ret_veto(joana_memoria.intencoes)'::regprocedure); de := $r$joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo)$r$;
  if position(de in d) = 0 then raise exception 'PARAR: âncora 2'; end if;
  d := replace(d, de, '(' || de || ' or joana_memoria._ret_nao_duplicar(e.texto))');
  -- V-2: "prossiga com o pedido da mensagem N" vale de outra conversa do MESMO titular no MESMO projeto, só com o número da mensagem do pedido
  de := $r$where l.protocolo = i.protocolo and l.seq > v.s and l.efeito = 'nenhum'$r$; if position(de in d) = 0 then raise exception 'PARAR: âncora 3'; end if;
  execute replace(d, de, $r$where (l.protocolo = i.protocolo or (joana_memoria._enc_norm(e.texto) ~ ('\ymensagem ' || i.seq || '\y') and exists (select 1 from estudio_joana.pedidos k where k.protocolo = l.protocolo and k.solicitante = i.solicitante and k.projeto = i.projeto) and not exists (select 1 from joana_memoria.intencao_leituras w join estudio_joana.eventos y on y.protocolo = w.protocolo and y.seq = w.seq where w.protocolo = l.protocolo and w.seq > l.seq and w.efeito <> 'nenhum' and not (w.efeito = 'duvida' and joana_memoria._ret_consulta(y.texto, i.titulo || ' ' || i.objetivo))))) and l.seq > v.s and l.efeito = 'nenhum'$r$);
end $$;
commit;
