-- D1 · P-1 (ORD-20261224-2FA4K3P5): a Central não aceita conclusão sem recebimento legítimo nem fora da validade. PROPOSTA DE LABORATÓRIO, NÃO APLICADA.
-- Base real (lida pela Joana no HML em 24/12/2026): pts_central md5 e869b4313617896f874a6ecb51df061b (v5.10) e _fase md5 36ee2a61dab8915d009f82676f3a588f (v5.5).
-- Toda conclusão, por qualquer rota (Edge/ponte 'fase', canal Ed25519 do D3, acionamento D4–D8, pts_central_v57, RPC direta), termina como uma linha
-- fase = 'conclusao' em pts_hml.ordem_atividade. A guarda fica nesse ponto único. Nenhuma função existente muda: os dois md5 acima continuam iguais.
-- A conclusão só entra se, com a ordem travada:
--   1. a ordem existe, é do agente que conclui e ainda não está encerrada (duas conclusões ao mesmo tempo: a segunda é recusada);
--   2. a validade não passou: vale a MENOR entre a coluna expira_em e a do texto assinado; ordem sem validade nenhuma é recusada;
--   3. quem conclui é o emissor dono do canal do agente, e o MESMO emissor registrou 'recebida' ou 'sessao_iniciada' depois da última retomada e do último impedimento.
-- Exceção única: a entrega de credencial, gravada pela própria Central (por = 'central') em ordem de classe 'credencial', não tem recebimento; a validade vale.
-- Recusa = exceção P0001 (a Edge responde 422 com o motivo) e a transação inteira volta: nem linha, nem estado, nem caixa. Só a fase 'conclusao' é julgada.
-- O segundo md5 aceito é o mesmo pts_central depois da continuação por eventos (ORD-20261224-TT7KRC11), se ela vier antes; a ordem das duas não importa.
-- Aditivo: 1 função + 1 gatilho. Não lê nem altera ordem antiga na instalação. Volta: p1_conclusao_guarda_volta.sql. Antes: conferir_antes.sql.
begin;
set local lock_timeout = '3s';
do $$ begin
  if coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_central(text,jsonb)')), '-') not in ('e869b4313617896f874a6ecb51df061b', 'b49b7a2f744d8df81dce109c7da1fa86')
     or (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml._fase(bigint,text,text,text,text,text)')) is distinct from '36ee2a61dab8915d009f82676f3a588f' then
    raise exception 'P-1 NÃO INSTALADO: pts_central ou _fase não são os da base conferida'; end if;
end $$;

create or replace function pts_hml.d1_conclusao_guarda() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; vale timestamptz; corte bigint;
begin
  -- mesma ordem de travas do cancelamento assinado e da decisão segura (decisões → tarefa → ordem): sem isto, cancelar e concluir juntos dão impasse
  select * into o from pts_hml.ordens where id = new.ordem;
  perform 1 from pts_hml.decisoes where tarefa = o.tarefa and decidido_em is null order by id for update;
  perform 1 from pts_hml.tarefas where id = o.tarefa for update;
  select * into o from pts_hml.ordens where id = new.ordem for no key update;   -- cancelamento, retomada ou outra conclusão ao mesmo tempo: um espera o outro
  if o.id is null or new.agente is distinct from o.para then
    raise exception 'CONCLUSÃO RECUSADA (P-1): a ordem não existe ou é de outro agente' using errcode = 'P0001'; end if;
  if o.estado in ('concluida','cancelada','recusada') then
    raise exception 'CONCLUSÃO RECUSADA (P-1): a ordem % já está encerrada (%)', o.ordem_id, o.estado using errcode = 'P0001'; end if;
  vale := least(o.expira_em, (o.ord->>'expira_em')::timestamptz);   -- least ignora nulo
  if vale is null then raise exception 'CONCLUSÃO RECUSADA (P-1): a ordem % não tem validade', o.ordem_id using errcode = 'P0001'; end if;
  if clock_timestamp() >= vale then   -- a hora de agora, não a do início da transação: a espera pela trava conta
    raise exception 'CONCLUSÃO RECUSADA (P-1): a ordem % venceu às %; peça nova ordem assinada', o.ordem_id, to_char(vale at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS"Z"') using errcode = 'P0001'; end if;
  if new.por = 'central' and o.classe is not distinct from 'credencial' then return new; end if;
  select coalesce(max(a.id), 0) into corte from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase in ('retomada','impedimento');
  if not exists (select 1 from pts_hml.canais c where c.agente = o.para and c.emissor = new.por)
     or not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.id > corte and a.fase in ('recebida','sessao_iniciada') and a.por = new.por and a.agente = o.para) then
    raise exception 'CONCLUSÃO RECUSADA (P-1): a ordem % não tem recebimento válido deste emissor nesta rodada; registre recebida antes', o.ordem_id using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_conclusao_guarda() from public, anon, authenticated, service_role;

-- o nome fica depois de d3_*/d4_* (as recusas e as travas deles continuam vindo primeiro) e antes de ordem_atividade_hash
drop trigger if exists guarda_conclusao_p1 on pts_hml.ordem_atividade;
create trigger guarda_conclusao_p1 before insert on pts_hml.ordem_atividade for each row when (new.fase = 'conclusao') execute function pts_hml.d1_conclusao_guarda();
commit;
