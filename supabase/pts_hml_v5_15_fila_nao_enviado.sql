-- PTS registro v5.15 (OD 016 · ORD-20261216-QB798VR7 · A5 O-1) — PROPOSTA LOCAL, NÃO APLICADA. Só homologação, só depois da A4 (v5.12+v5.13)
-- e com autorização própria do Renato (P-5), junto da A5 (função pts-hml com central_v512.ts).
-- O-1: quando a FUNÇÃO prova que nada saiu (canal sem URL/token nos segredos, ou URL fora do formato), o disparo reivindicado pela varredura
-- NÃO pode consumir o teto (antes: status 0 = sem retorno = teto consumido = "falso consumo"). Com nao_enviado='true' o banco faz, na MESMA
-- transação: estorno da reserva + impedimento 'canal' (a ordem não fica rodando sem canal; retomar = corrigir o segredo e nova ordem assinada).
-- Nada mais muda: os outros fila_resultado (2xx, recusa comprovada, ambíguo, sem retorno, assinatura recusada) seguem pela v5.12 igual.
-- R-2 (nota 158): o UPDATE do estorno confere o número de linhas; 0 linha = 409 sem gravar nada.
-- R-3 (ORD-20261216-QFJVPEWQ): ORIGEM do nao_enviado e proteção contra declaração indevida (a declaração NÃO relaxa o teto):
--   origem única: central_v512.ts (cicloFilaV512) manda nao_enviado='true' SÓ quando fireCanal devolve enviado=false, isto é, ANTES de
--   qualquer fetch (sem URL/token nos segredos ou URL fora do formato), sempre com status_http 0. Quem chama pts_central é só o
--   service_role (a função); pts_central_v515 não tem grant para ninguém. O banco não tem como provar que nada saiu, então limita o dano:
--   (a) nao_enviado com status_http diferente de 0/nulo é contraditório (houve resposta HTTP) → 422 sem gravar nada;
--   (b) no máximo 1 estorno por nao_enviado por agente em 24 h. A partir do 2º, a declaração é ignorada e o disparo segue o caminho
--       conservador da v5.12 (sem retorno: teto CONSUMIDO, sem redisparo, impedimento para o Renato). Um canal realmente sem
--       configuração já foi impedido no 1º; repetir não pode liberar teto.
-- Volta: supabase/procedimentos/od016_v5_15_volta.sql (a casca volta a chamar a v5.12; nada é apagado de dado).
begin;
do $$ begin
  if to_regprocedure('public.pts_central_v512(text,jsonb)') is null or to_regclass('pts_hml.fila_intervalo') is null then
    raise exception 'v5.15 exige a v5.12 (pts_central_v512 e pts_hml.fila_intervalo) aplicada antes'; end if;
end $$;

create or replace function public.pts_central_v515(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare f pts_hml.fila_intervalo; o pts_hml.ordens; r jsonb; n int; ag text;
begin
  if op = 'fila_resultado' and coalesce(p->>'nao_enviado', '') = 'true' and coalesce(p->>'assinatura_recusada', '') <> 'true' then
    -- R-3 (a): nao_enviado só com status_http 0/ausente; qualquer outro valor contradiz a declaração → 422, nada gravado
    if coalesce(nullif(p->>'status_http', ''), '0') <> '0' then
      return jsonb_build_object('status', 422, 'erro', 'R-3: nao_enviado contraditório (status_http ' || (p->>'status_http') || '); nada gravado'); end if;
    select * into f from pts_hml.fila_intervalo where ordem = p->>'codigo' and estado = 'disparando' and acionamento = (p->>'acionamento')::bigint for update;
    if f.ordem is null then return jsonb_build_object('status', 409, 'erro', 'disparo inexistente, de outro acionamento ou já com resultado'); end if;
    -- R-3 (b): no máximo 1 estorno por nao_enviado por agente em 24 h; depois disso a declaração não relaxa o teto (caminho da v5.12)
    select agente into ag from pts_hml.acionamentos_central where id = f.acionamento;
    if exists (select 1 from pts_hml.acionamentos_central where agente = ag and id <> f.acionamento
                and estorno like 'nada enviado:%' and coalesce(concluido_em, em) >= now() - interval '24 hours') then
      return public.pts_central_v512(op, (p - 'nao_enviado') || jsonb_build_object('status_http', 0,
        'resposta', left('nao_enviado ignorado (R-3: já houve estorno por nao_enviado deste agente em 24 h): ' || coalesce(p->>'motivo', ''), 280)))
        || jsonb_build_object('nao_enviado_ignorado', true);
    end if;
    update pts_hml.acionamentos_central set resultado = 'falhou', concluido_em = now(), estorno = 'nada enviado: canal sem configuração na função',
      resposta = left('não enviado pela função: ' || coalesce(p->>'motivo', ''), 300) where id = f.acionamento and resultado = 'pendente';
    -- R-2 (nota 158): o estorno só vale se EXATAMENTE 1 acionamento pendente foi encerrado. Senão nada é gravado (409) e a fila segue
    -- 'disparando' para o caminho normal da v5.12 (sem estorno = conservador). Até aqui só o UPDATE acima escreveu, e com 0 linhas.
    get diagnostics n = row_count;
    if n <> 1 then return jsonb_build_object('status', 409, 'erro', 'estorno recusado: acionamento ' || f.acionamento || ' não estava pendente (' || n || ' linha(s))'); end if;
    select * into o from pts_hml.ordens where id = f.ordem_ref for update;
    r := pts_hml._central_impedir(o, 'canal', 'fila A1: a função não enviou o /fire (' || left(coalesce(p->>'motivo', 'canal sem configuração'), 160) ||
      '); teto estornado; corrigir o canal e emitir nova ordem assinada');
    update pts_hml.fila_intervalo set estado = 'impedida', motivo = 'não enviado pela função (canal sem configuração); teto estornado', resultado = r where ordem = f.ordem;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'R-2: fila_intervalo de % não atualizada (% linhas); transação desfeita', f.ordem, n; end if;
    return jsonb_build_object('status', 200, 'fila', 'impedida', 'estorno', true, 'nao_enviado', true);
  end if;
  return public.pts_central_v512(op, p);
end $$;

create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op in ('acionar_checar','fila_varrer','fila_resultado','fila_situacao') then return public.pts_central_v515(op, p); end if;
  if op in ('acionamento_resultado','fase') then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v510(op, p);
end $$;

revoke all on function public.pts_central(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb) to service_role;
revoke all on function public.pts_central_v515(text, jsonb) from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;
