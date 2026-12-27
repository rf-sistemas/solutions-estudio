-- Janela do D1 para a correção pedida pelo D3 (D1, 27/12/2026, ORD-20261227-L0ZUYXM7, TSK-20261217-G1EB1T). LABORATÓRIO, NÃO APLICADO.
-- Lacuna: o parecer CORRIGIR chega com o D1 sem janela. O retorno nativo guarda a correção em "aguardando" (sem_janela), sem emitir ordem; a rodada das janelas só enxerga
-- ordem e pedido do titular, não vê trabalho, não abre a janela, e depois de 72 h o evento vai ao titular.
-- Delta: uma função de leitura e UMA linha em pts_hml._jd_precisa. Só o D1. A linha é inserida no texto que estiver instalado, então a correção do D3 (b595f80) fica como está.
-- Não abre janela, não emite e não aciona nada: só responde "há trabalho". Quem abre é a rodada, com a delegação assinada, a prontidão, a pausa e o saldo de sempre;
-- quem emite é o retorno nativo, que confere tudo de novo. Volta: janela_retorno_corrigir_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml._jd_precisa(text)') is null then raise exception 'PARAR: faltam as janelas delegadas (ecd1db1)'; end if;
  if to_regclass('joana_memoria.retornos') is null or to_regprocedure('joana_memoria._ret_ligado()') is null then raise exception 'PARAR: falta o retorno nativo'; end if;
  if to_regprocedure('pts_hml._jd_retorno_corrigir(timestamptz)') is not null then raise exception 'PARAR: já instalado'; end if;
end $$;
-- há correção do D3 esperando só por janela? As mesmas condições com que o ciclo a emitiria depois: ligado, evento posterior à ativação e dentro do prazo, pedido não cancelado nem
-- suspenso, sem mensagem do titular por ler nem veto, e projeto dentro da delegação em vigor. p_corte: o que já esperava quando a janela fechou por falta de trabalho não conta de novo
create function pts_hml._jd_retorno_corrigir(p_corte timestamptz) returns boolean language plpgsql stable security definer set search_path = pts_hml, pg_temp as $f$
begin
  if not joana_memoria._ret_ligado() then return false; end if;
  return exists (select 1 from joana_memoria.retornos r join joana_memoria.intencoes i on i.id = r.intencao join pts_hml.tarefas t on t.id = r.tarefa
      join pts_hml.jd_delegacoes d on d.encerrada_em is null and d.ate > now()
    where r.estado = 'aguardando' and r.decisao = 'corrigir' and r.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta')
      and r.em > now() - make_interval(hours => least(72, joana_memoria._ret_cfg('retorno_max_horas')::int)) and r.atividade > joana_memoria._ret_cfg('retorno_desde')::bigint
      and greatest(r.entrou_em, r.atualizado_em) > p_corte
      and i.estado <> 'cancelada' and i.suspensa_em is null and joana_memoria._enc_nao_lida(i.protocolo, i.autorizada_seq) is null and joana_memoria._ret_veto(i) is null
      and (jsonb_typeof(d.corpo->'projetos') is distinct from 'array' or d.corpo->'projetos' ? t.projeto));
end $f$;
revoke all on function pts_hml._jd_retorno_corrigir(timestamptz) from public, anon, authenticated, service_role;
do $$ declare d text := pg_get_functiondef('pts_hml._jd_precisa(text)'::regprocedure);
  a constant text := E'  if p_agente = ''dev1-claude'' and to_regclass(''joana_memoria.intencoes'') is not null then\n';
  n constant text := E'  if p_agente = ''dev1-claude'' and pts_hml._jd_retorno_corrigir(corte) then return ''correção do D3 esperando janela''; end if;   -- ORD-20261227-L0ZUYXM7\n';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 or position('corte := coalesce(corte, ''-infinity'');' in d) not between 1 and position(a in d) then raise exception 'PARAR: _jd_precisa não é a conferida'; end if;
  if position('''corrigir''' in d) > 0 then raise exception 'PARAR: _jd_precisa já trata a correção; conferir antes'; end if;
  execute replace(d, a, n || a);
end $$;
commit;
