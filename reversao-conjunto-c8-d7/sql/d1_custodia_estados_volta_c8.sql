-- D7 · PROPOSTA DE LABORATÓRIO, NÃO APLICADA. Usar no lugar da volta do passo 15 quando o C-8 (04cb4fb) está instalado.
-- Preserva as quatro funções do C-8. Dono das peças originais: D1. Precisa de auditoria do D3 e de autorização do Renato.
-- Volta do D1 · RT-4, C-8 e C-9: desfaz as mesmas trocas pontuais (texto novo → texto de antes, conferido) e retira as funções do D1.
-- Nada gravado se perde: eventos, decisões, custódia e autorizações ficam como estão.
begin;
do $$
declare x text[]; def text; n int; i int;
  trocas text[][] := array[
    -- C-8: variável do fato
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;$a$,
     $b$declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int; v_fato jsonb := '{}'::jsonb;$b$],
    -- C-8: o estado só passa com o fato da Central (antes da trava de limite, depois das regras de papel e do R-PTS-03)
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)$a$,
     $b$    -- C-8 (D1): com ordem da Central, o estado segue os FATOS dela (recebida, ENTREGA, parecer APROVADO do mesmo commit)
    if not humano then
      v_fato := pts_hml.d1_fato_estado(p_tarefa, para);
      if v_fato ? 'erro' then return jsonb_build_object('status',422,'erro','C-8: ' || (v_fato->>'erro')); end if;
    end if;
    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)$b$],
    -- C-8: o estado gravado cita o fato
    ['pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text)',
     $a$    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs')$a$,
     $b$    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs') || v_fato$b$],
    -- RT-4: cada decisão listada leva os eventos assinados da cadeia
    ['public.pts_custodia(text, jsonb)',
     $a$      select dd.id, dd.tarefa, dd.motivo, $a$,
     $b$      select dd.id, dd.tarefa, dd.motivo, pts_hml.d1_cadeia_decisao(dd.id, dd.tarefa) cadeia, $b$],
    -- RT-4 (inverso) e C-9: eventos assinados, autorizações COORDENA/1 e ordens que dependem delas
    ['public.pts_custodia(text, jsonb)',
     $a$    return jsonb_build_object('decisoes', coalesce((select jsonb_agg(x order by x.id) from ($a$,
     $b$    return pts_hml.d1_custodia_extra(p) || jsonb_build_object('decisoes', coalesce((select jsonb_agg(x order by x.id) from ($b$]];
begin
  foreach x slice 1 in array trocas loop
    def := pg_get_functiondef(x[1]::regprocedure);
    n := (length(def) - length(replace(def, x[3], ''))) / length(x[3]);
    if n <> 1 then raise exception 'volta D1: trecho novo em % apareceu % vez(es) — nada foi desfeito', x[1], n; end if;
  end loop;
  for i in reverse array_length(trocas, 1) .. 1 loop   -- ordem inversa: o corpo deixa de usar v_fato antes de a declaração sair
    execute replace(pg_get_functiondef(trocas[i][1]::regprocedure), trocas[i][3], trocas[i][2]);
  end loop;
end $$;
drop function if exists pts_hml.d1_custodia_extra(jsonb);
drop function if exists pts_hml.d1_cadeia_decisao(bigint, text);
-- ÚNICA DIFERENÇA para a volta original (95f4e26:custodia/sql/d1_custodia_estados_volta.sql): d1_fato_estado também é do C-8 (04cb4fb).
-- Com o C-8 instalado (c8_ler existe), a função fica, porque já estava lá antes do passo 15. Sem o C-8, sai como na original.
do $$ begin
  if to_regprocedure('pts_hml.c8_ler(text,text)') is null then
    drop function if exists pts_hml.d1_fato_estado(text, text);
  elsif (select md5(p.prosrc) from pg_proc p where p.oid = to_regprocedure('pts_hml.d1_fato_estado(text,text)')) is distinct from 'fb08beeeb1e51eff5516a688c2c85be2' then
    raise exception 'volta com C-8: d1_fato_estado não é a do C-8 04cb4fb: nada foi desfeito';
  end if;
end $$;
commit;
