-- Acompanhamento D1–D8 → avisos da Joana (D6, 21/12/2026). PROPOSTA para o D1. NÃO APLICADO no banco real.
-- Reaproveita o que já existe: pts_hml.alertas (chave ÚNICA, a mesma tabela da vigia da Central) → public.pts_central_avisos (B9, D1)
-- → ferramenta central_avisos do MCP da Joana. Nenhuma tabela nova. Só acrescenta linhas em pts_hml.alertas.
-- Travas no banco (repetem as do JS, defesa em profundidade):
--   leitura com mais de 10 min → nada grava; evidência fora de [agora − 2 h, agora + 5 min] → recusada; chave fora do formato → recusada;
--   chave repetida → "repetido" (ON CONFLICT DO NOTHING); nada aqui cria, muda ou aciona ordem.
-- Volta: drop function pts_hml.acompanhamento_registrar(jsonb); delete from pts_hml.alertas where tipo like 'dev\_%' (só se o D1 decidir).

create or replace function pts_hml.acompanhamento_registrar(p jsonb)
returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare
  v_lido timestamptz; e jsonb; v_em timestamptz; v_id bigint; v_ordem bigint; v_agente text;
  v_gravados int := 0; v_repetidos int := 0; v_recusados jsonb := '[]'::jsonb;
  ids constant jsonb := '{"D1":"dev1-claude","D2":"desenvolvedor-2","D3":"desenvolvedor-3"}';
begin
  begin v_lido := (p->>'lido_em')::timestamptz; exception when others then v_lido := null; end;
  if v_lido is null or v_lido < now() - interval '10 minutes' or v_lido > now() + interval '5 minutes' then
    return jsonb_build_object('ok', false, 'erro', 'leitura ausente ou antiga: nada gravado', 'gravados', 0);
  end if;
  for e in select * from jsonb_array_elements(coalesce(p->'eventos', '[]'::jsonb)) loop
    begin v_em := (e->>'em')::timestamptz; exception when others then v_em := null; end;
    if coalesce(e->>'chave','') !~ '^acomp:D[1-8]:(inicio|conclusao|impedimento|disponivel):[a-z_]{1,30}:[A-Za-z0-9._:-]{1,80}:\d{4}-\d{2}-\d{2}T[0-9:.]+Z$'
       or coalesce(e->>'tipo','') not in ('dev_iniciou','dev_concluiu','dev_impedido','dev_disponivel')
       or split_part(e->>'chave', ':', 3) <> ('{"dev_iniciou":"inicio","dev_concluiu":"conclusao","dev_impedido":"impedimento","dev_disponivel":"disponivel"}'::jsonb ->> (e->>'tipo')) then
      v_recusados := v_recusados || jsonb_build_object('chave', left(e->>'chave', 120), 'motivo', 'formato'); continue;
    end if;
    if v_em is null or v_em < now() - interval '2 hours' or v_em > now() + interval '5 minutes' then
      v_recusados := v_recusados || jsonb_build_object('chave', e->>'chave', 'motivo', 'evidência fora da janela'); continue;
    end if;
    v_agente := ids->>split_part(e->>'chave', ':', 2);
    select o.id into v_ordem from pts_hml.ordens o where o.codigo = e->>'ordem_codigo';
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe, em)
    values (e->>'chave', e->>'tipo', v_agente, v_ordem, left(coalesce(e->>'detalhe', '{}'), 2000), v_em)
    on conflict (chave) do nothing returning id into v_id;
    if v_id is null then v_repetidos := v_repetidos + 1; else v_gravados := v_gravados + 1; end if;
    v_id := null; v_ordem := null;
  end loop;
  return jsonb_build_object('ok', true, 'gravados', v_gravados, 'repetidos', v_repetidos, 'recusados', v_recusados);
end $$;
revoke all on function pts_hml.acompanhamento_registrar(jsonb) from public;
grant execute on function pts_hml.acompanhamento_registrar(jsonb) to service_role;
