-- D4 · 4ª missão · H-3 — PROPOSTA, NÃO APLICADA. Complemento OPCIONAL de d4_central_seguro.sql: fecha a duplicidade em TODAS as rotas
-- de emissão, não só na do MCP. Rotas que gravam ordem hoje (51e61a1): MCP ordem_emitir (index.ts:316), Edge pts-hml painel (436) e
-- agente (581), e qualquer chamada RPC direta a pts_central('emitir') com service_role. Todas terminam no MESMO insert em pts_hml.ordens;
-- este gatilho trava ali: mesma chave agente+tarefa+finalidade (lock por chave, o mesmo de emitir_unico) com ordem viva = recusa.
-- Exceções: controle (reabrir/cancelar) e ordem assinada pelo Renato (emissor renato.couto, pela passkey: a decisão final é dele).
-- Limite (o mesmo de toda a Central): com service_role o banco confia no 'conferida' de quem chama; a assinatura é conferida na Edge/MCP. A lista EXATA de conhecidas do M-4 passa porque emitir_unico a confere antes e marca a transação (d4.conhecidas_ok).
-- Aditivo: 1 função + 1 gatilho novos; não altera função, tabela, política nem dado. Volta: sql/d4_ordem_unica_volta.sql (2 drops);
-- sql/d4_volta.sql também derruba os dois (G-3: nenhuma ordem de volta deixa o gatilho órfão).
-- v16 final (parecer D3 db9a5df):
--   G-3 se as funções do D4 já não existirem (volta parcial fora de ordem), o gatilho NÃO bloqueia a Central: deixa passar e avisa;
--   G-4 a marca d4.conhecidas_ok só vale se o insert vier de DENTRO de pts_central_d4 (pilha de chamadas): pôr a marca à mão e chamar
--       pts_central('emitir') direto não desliga a trava.
begin;
create or replace function pts_hml.d4_ordem_unica() returns trigger language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare k text; vivas text; pilha text;
begin
  if to_regprocedure('pts_hml.d4_finalidade(text,text)') is null or to_regprocedure('pts_hml.d4_fila_classificada(timestamptz)') is null then
    raise warning 'd4_ordem_unica: funções do D4 ausentes (volta parcial); a trava de duplicidade está inativa — rode sql/d4_ordem_unica_volta.sql';
    return new;   -- G-3: nunca derruba a emissão oficial por dependência órfã
  end if;
  if new.tipo = 'controle' or new.para is null or coalesce(new.emissor_ord, '') = 'renato.couto' then return new; end if;   -- decisão do Renato
  k := coalesce(new.para, '?') || '|' || coalesce(new.tarefa, '-') || '|' || pts_hml.d4_finalidade(new.texto, new.tipo);
  perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));
  get diagnostics pilha = pg_context;
  if current_setting('d4.conhecidas_ok', true) = k and position('PL/pgSQL function public.pts_central_d4(text,jsonb) line' in pilha) > 0 then
    return new; end if;   -- G-4: só emitir_unico (que conferiu a lista exata do M-4) usa a marca
  select string_agg(x.codigo || ' (' || x.categoria || ')', ', ' order by x.codigo) into vivas from pts_hml.d4_fila_classificada(now()) x
   where x.chave = k and x.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado');
  if vivas is not null then
    raise exception 'NÃO EMITIR: já há ordem viva com a mesma chave (%): %', k, vivas using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d4_ordem_unica() from public, anon, authenticated;
drop trigger if exists d4_ordem_unica on pts_hml.ordens;
create trigger d4_ordem_unica before insert on pts_hml.ordens for each row execute function pts_hml.d4_ordem_unica();
commit;
