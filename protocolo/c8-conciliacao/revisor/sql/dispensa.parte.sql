-- ---------- NOVO · c8_dispensa: esta entrega já foi conferida pela auditoria nativa? ----------
-- Só leitura. O motor (aviso de agente parado) e o vigia (reabertura do item) perguntam aqui antes de cobrar o revisor da tarefa.
-- Verdadeira só com TUDO isto: tarefa em "executada"; o item mais novo do revisor é o que c8_conciliar reteve citando ESTE parecer (o item
-- recebido é imutável e a etiqueta só nasce lá: o executor não consegue forjar); o evento da cadeia cita as mesmas duas fases; e a Central
-- ainda confirma as duas: últimas conclusões das ordens, hash conferido, APROVADO, sem ordem de execução ou auditoria mais nova.
-- Não depende de c8_focal, que vence e é retirada, nem da nativa. Qualquer dúvida ou erro = falsa = a cobrança de antes. Nunca derruba o motor.
create function pts_hml.c8_dispensa(p_tarefa text) returns boolean language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text[]; obs text; a pts_hml.ordens; x pts_hml.ordens; fa pts_hml.ordem_atividade; fx pts_hml.ordem_atividade;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.estado is distinct from 'executada' or t.revisor is null then return false; end if;
  select regexp_match(c.encerrado, '^C-8: retido, parecer nativo (ORD-[0-9]{8}-[0-9A-Z]{8}) fase ([0-9]{1,18}) sha256 ([0-9a-f]{64}) da entrega (ORD-[0-9]{8}-[0-9A-Z]{8})$') into m
    from pts_hml.caixa c where c.tarefa = p_tarefa and c.agente = t.revisor and c.motivo <> 'informar' order by c.id desc limit 1;
  if m is null then return false; end if;
  select * into a from pts_hml.ordens where ordem_id = m[1] and tarefa = p_tarefa and tipo = 'auditar' and estado = 'concluida';
  select * into x from pts_hml.ordens where ordem_id = m[4] and tarefa = p_tarefa and tipo = 'executar' and estado = 'concluida';
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' order by id desc limit 1;
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fx.id is null or (fa.id::text, fa.hash) is distinct from (m[2], m[3]) or fa.id < fx.id or fa.detalhe !~ '^\s*PARECER:[ \t]*APROVADO[ \t]' then return false; end if;
  if exists (select 1 from pts_hml.ordem_atividade f where f.id in (fa.id, fx.id) and f.hash is distinct from encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
       || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then return false; end if;
  if exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo in ('executar', 'auditar') and o.id > x.id and o.id <> a.id and o.estado not in ('cancelada', 'recusada')) then return false; end if;
  select v.dados->>'obs' into obs from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' order by v.seq desc limit 1;
  return coalesce(strpos(obs, 'fase ' || fx.id || ' sha256 ' || fx.hash || ';') > 0 and strpos(obs, 'na ordem ' || a.ordem_id || ', fase ' || fa.id || ' sha256 ' || fa.hash || ',') > 0, false);
exception when others then return false;   -- o motor atende todas as tarefas: um defeito aqui não pode pará-lo
end $$;
revoke all on function pts_hml.c8_dispensa(text) from public, anon, authenticated, service_role;
