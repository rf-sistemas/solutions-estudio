-- TSK-20261218-K4K2A3 · condição C1 do parecer D3 (piloto SOL @ef7ae54, P-1): VOLTA DE EMERGÊNCIA do escopo 'sol'.
-- Uso EXCLUSIVO do Renato. A volta normal (volta-escopo-sol.sql) recusa enquanto houver tarefa sol aberta com dev1-claude/revisor-auto
-- (hoje: NZ1PNT e G1EB1T); esta tira 'sol' dos dois emissores MESMO com tarefa aberta, para cortar o acesso na hora.
-- O que faz, numa transação:
--   1. confere que só dev1-claude e revisor-auto mudam e que o estado é {teste} ou {teste,sol} (senão aborta, nada muda);
--   2. lista as tarefas sol abertas que ficam ÓRFÃS (executor/revisor sem escopo) — NOTICE e, se a tabela existir, um alerta
--      'piloto_sol_orfa' por tarefa (pts_hml.alertas é só de inserção; a chave = tarefa evita duplicar);
--   3. devolve os dois emissores a {teste}. Não mexe nas tarefas (nem estado, nem executor), nem em token, agente, canal ou política.
-- Idempotente: rodar de novo não muda nada e não duplica alertas. Depois: decidir as órfãs (reatribuir/cancelar) pelo caminho normal.
begin;
do $$
declare r record; n int := 0; orfas text[];
begin
  for r in select id, projetos, agentes, pode_humano, pode_orquestrar from pts_hml.emissores where id in ('dev1-claude', 'revisor-auto') for update loop
    if r.agentes <> array[r.id] then raise exception 'volta de emergência: % com agentes inesperados % — nada feito', r.id, r.agentes; end if;
    if r.projetos not in (array['teste'], array['teste', 'sol']) then
      raise exception 'volta de emergência: % com projetos inesperados % (esperado {teste} ou {teste,sol}) — nada feito', r.id, r.projetos; end if;
  end loop;
  select array_agg(t.id || ' (' || t.estado || ', executor ' || coalesce(t.executor, '-') || ', revisor ' || coalesce(t.revisor, '-') || ')' order by t.id) into orfas
    from pts_hml.tarefas t where t.projeto = 'sol' and t.estado not in ('publicada', 'rejeitada', 'cancelada')
     and (t.executor in ('dev1-claude', 'revisor-auto') or t.revisor in ('dev1-claude', 'revisor-auto'));
  if orfas is not null then
    raise notice 'volta de emergência: % tarefa(s) sol ficam órfãs: %', cardinality(orfas), array_to_string(orfas, '; ');
    if to_regclass('pts_hml.alertas') is not null then
      execute $q$insert into pts_hml.alertas (chave, tipo, detalhe)
        select 'piloto_sol_orfa:' || t.id, 'piloto_sol_orfa',
               'volta de emergência do escopo sol: tarefa ' || t.id || ' (' || t.estado || ') ficou sem escopo para ' ||
               concat_ws('/', nullif(t.executor, ''), nullif(t.revisor, '')) || '; decidir reatribuir ou cancelar pelo caminho normal'
          from pts_hml.tarefas t where t.projeto = 'sol' and t.estado not in ('publicada', 'rejeitada', 'cancelada')
           and (t.executor in ('dev1-claude', 'revisor-auto') or t.revisor in ('dev1-claude', 'revisor-auto'))
        on conflict (chave) do nothing$q$;
    end if;
  end if;
  update pts_hml.emissores set projetos = array['teste'] where id in ('dev1-claude', 'revisor-auto') and projetos <> array['teste'];
  get diagnostics n = row_count;
  raise notice 'volta de emergência: % emissor(es) devolvido(s) a {teste}', n;
end $$;
commit;
