-- Volta de retorno_vetos.sql: _ret_consulta e _ret_veto voltam ao texto do retorno nativo (f47eb85) e _ret_nao_duplicar sai. Não liga nem desliga o ciclo.
begin;
do $$ begin
  if to_regprocedure('joana_memoria._ret_nao_duplicar(text)') is null then raise exception 'PARAR: retorno_vetos não está aplicada'; end if;
end $$;
create or replace function joana_memoria._ret_consulta(p_texto text, p_pedido text) returns boolean language plpgsql immutable set search_path = pg_catalog, pg_temp as $f$
declare n text := joana_memoria._enc_norm(p_texto); f text; x text; pede boolean; anda boolean; tem boolean := false; w text; ped text[];
begin
  if n = '' or length(n) > 300 then return false; end if;
  select coalesce(array_agg(distinct m[1]), '{}') into ped from regexp_matches(joana_memoria._enc_norm(p_pedido), '[a-z0-9]{4,}', 'g') m
   where m[1] !~ '^(?:par[aeo]|pare|paus|segur|esper|aguard|adi[aeo]|cancel|suspen|desist|autoriz|aprov|liber|confirm|revis|mud|troc|alter|tir|remov|exclu|apag|delet|desf|volt|refa|refe|interromp|bloque|encerr|encaminh|mand|envi|public|implant|precis|dev|pod|poss|quer|nunca|antes|depois|somente|apenas|caso|outr|mesmo|melhor|porque)';
  for f in select m[1] from regexp_matches(n, '([^.!?;\n]+[.!?;\n]*)', 'g') m loop
    x := btrim(regexp_replace(f, '[.!?;\n]+$', ''), ' ,:'); continue when x = '';
    if x ~ '^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|muito|obrigad[oa]|valeu|ok|certo|perfeito|otimo|legal|entendi|beleza|por favor|(?:fico )?no aguardo)[, ]*)+$' then tem := true; continue; end if;
    x := regexp_replace(x, '^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor|por gentileza|obrigad[oa]|ok|certo|e|entao)\y[,!: ]*)+', '');
    if x ~ '^me avis[ae] (?:quando|assim que) (?:(?:o|a|isso|tudo) ?(?:(?:d1|d3|parecer|auditoria|pedido|ordem|entrega|resultado) )?)?(?:terminar|acabar|concluir|sair|chegar|ficar pront[oa]|tiver (?:novidades?|resposta|resultado))(?:,? por favor)?$' then tem := true; continue; end if;
    pede := x ~ '^(?:(?:voce |vc )?(?:pode|consegue|poderia|sabe) me (?:dizer|falar|informar|contar)|me (?:diga|diz|fala|fale|conta|conte|informe|informa)|(?:so )?(?:quero|queria|gostaria de) saber|sabe dizer)\y';
    if not pede and f !~ '\?' then return false; end if;
    x := regexp_replace(x, '^(?:(?:voce |vc )?(?:pode|consegue|poderia|sabe) me (?:dizer|falar|informar|contar)|me (?:diga|diz|fala|fale|conta|conte|informe|informa)|(?:so )?(?:quero|queria|gostaria de) saber|sabe dizer)(?: se)?\y[,: ]*', '');
    x := regexp_replace(x, '\y(?:ainda )?nao (?=(?:terminou|acabou|comecou|saiu|chegou|respondeu|entregou|concluiu|ficou pront[oa]|esta pront[oa])\y)', 'ainda ');
    x := regexp_replace(x, '\yposso (?=(?:ver|acompanhar)\y)', '');
    -- pergunta que põe em dúvida o acerto, o aval ou o conteúdo, ou "para" como verbo ("já terminou, para?"): segura
    if x ~ '\y(?:por que|porque|quem (?:ja )?aprovou)\y|\ypara(?: ?[,:]|$| (?:tudo|aqui|ai|agora|isso|isto|ja|e)\y)|(?<!\ydeu )(?<!, )\ycerto\y|\yfica(?!m? pront)' or x !~ '\y(?:est[ao]o?|ta|como (?:ficou|ficaram|vai|anda|andam|foi|funciona)|qual|quais|quant[oa]s?|quando|onde|quem|o que|foi|foram|terminou|terminaram|acabou|acabaram|concluiu|comecou|comecaram|saiu|chegou|recebeu|respondeu|entregou|aprovou|reprovou|passou|deu|falta|tem|teve)\y' then return false; end if;
    -- as palavras do pedido só valem em pergunta de andamento ("como está o filtro?"); "tem mais tela?" e "falta o teste?" são dúvida sobre o conteúdo
    anda := x ~ '\y(?:como (?:esta|estao|ficou|ficaram|vai|anda|andam)|onde|quando|terminou|terminaram|acabou|acabaram|comecou|comecaram|saiu|entregou|pront[oa]s?)\y';
    for w in select m[1] from regexp_matches(x, '([a-z0-9]+)', 'g') m loop
      if w !~ '^(?:joana|voce|vc|e|o|a|os|as|um|uma|algum|alguma|d[aeo]s?|n[ao]s?|em|para|pra|pro|ao|com|por|pel[oa]s?|ate|desde|meu|minha|esse|essa|este|esta|isso|isto|ele|ela|eles|elas|ai|agora|hoje|ontem|ja|ainda|certo|ok|tudo|mais|muito|bem|coisa|como|qual|quais|quant[oa]s?|quando|onde|quem|que|estao|ta|fic(?:ou|aram|a|am|ar)|vai|vao|and(?:a|am)|foi|foram|era|sai|saiu|sair|comec(?:ou|aram|a)|termin(?:ou|aram|a|ar)|acab(?:ou|aram|a|ar)|conclu(?:iu|iram|i|ir|ido|ida)|pront[oa]s?|acontec(?:eu|e|endo)|fez|fizeram|faz|fazendo|trabalhando|executando|auditando|testando|rodando|entreg(?:ou|ue|a|aram)|cheg(?:ou|a|ar)|recebeu|respondeu|disse|achou|encontrou|aprovou|reprovou|passou|deu|funcion(?:a|ou|ando)|demor(?:a|ar|ou|ando)|lev(?:a|ou|ar)|falta|faltam|faltando|previst[oa]|previsao|prazo|tempo|horas?|minutos?|dias?|pedidos?|ordem|ordens|tarefas?|estado|status|situacao|andamento|fila|d1|d3|auditoria|auditor|parecer|resultados?|resposta|novidades?|noticias?|testes?|commit|ramo|link|erros?|problemas?|correcao|numero|codigo|etapa|passo|fase|proxim[oa]|ultim[oa]|versao|tem|teve|ver|vejo|acompanh(?:o|ar))$'
        and not (anda and w = any (ped)) then return false; end if; end loop;
    tem := true;
  end loop;
  return tem;
end $f$;
create or replace function joana_memoria._ret_veto(i joana_memoria.intencoes) returns bigint language sql stable security definer set search_path = pg_catalog, pg_temp as $f$
  with v as (select max(l.seq) s from joana_memoria.intencao_leituras l join estudio_joana.eventos e on e.protocolo = l.protocolo and e.seq = l.seq
              where l.protocolo = i.protocolo and l.seq > i.autorizada_seq and l.efeito <> 'nenhum' and not (l.efeito = 'duvida' and joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo)))
  select v.s from v where v.s is not null and not exists (
    select 1 from joana_memoria.intencao_leituras l join estudio_joana.eventos e on e.protocolo = l.protocolo and e.seq = l.seq
     where l.protocolo = i.protocolo and l.seq > v.s and l.efeito = 'nenhum' and joana_memoria._enc_norm(e.texto) ~ '\y(?:prossig|retom)' and joana_memoria._enc_norm(e.texto) !~ '\y(?:nao|nunca|nem|sem)\y'
       and case when joana_memoria._enc_norm(e.texto) ~ '\ymensagem [0-9]+' then joana_memoria._enc_norm(e.texto) ~ ('\ymensagem ' || i.seq || '\y')
                else not exists (select 1 from joana_memoria.intencoes z where z.protocolo = i.protocolo and z.id <> i.id and z.estado <> 'cancelada') end) $f$;
drop function joana_memoria._ret_nao_duplicar(text);
commit;
