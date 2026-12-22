-- Joana integral v1.4 · imagens: bloqueios do parecer D3 @741745e (TSK-20261221-EPWFC3) — D1, 21/12/2026. PROPOSTA, NÃO APLICADA.
-- Ordem: v1.1 (no ar) → v1.2 → v1.3 → v1.4 (SQL) → função v1.4. Só troca public.joana_integral_imagens e acrescenta 1 chave.
--   A-1  continuidade: devolve também as imagens das últimas N mensagens do solicitante ANTERIORES a esta (mesmo pedido), para a
--        pergunta seguinte sobre o print anterior; e quantas imagens ficaram de fora (mais antigas), para a Joana ser avisada.
--   A-4  (junto, é a mesma conferência) o solicitante precisa de acesso ativo de conversa no projeto (estudio_joana._membro do D4).
-- Sem ciência ou sem acesso: nenhum caminho do Storage é devolvido (a função não tem como baixar).
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_imagens(jsonb)') is null then raise exception 'v1.2 ausente: nada aplicado'; end if;
  if to_regprocedure('joana_memoria._idem(text,bigint)') is null then raise exception 'v1.3 ausente: nada aplicado'; end if;
end $$;
insert into joana_memoria.config (chave, valor, por) values ('imagens_continuidade', '2', 'd1-v1.4') on conflict (chave) do nothing;

create or replace function public.joana_integral_imagens(p jsonb) returns jsonb language plpgsql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; ciente boolean; acesso boolean; sq bigint; janela bigint[]; corte bigint;
begin
  if not _servico() then return jsonb_build_object('status', 403); end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'joana_integral_segredo' and decrypted_secret = coalesce(p->>'segredo', '')) then
    return jsonb_build_object('status', 403); end if;
  if coalesce(p->>'seq', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422); end if;
  sq := (p->>'seq')::bigint;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = sq;
  if ev.seq is null or ev.autor <> 'solicitante' or ev.tipo not in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') then
    return jsonb_build_object('status', 404, 'erro', 'mensagem do solicitante inexistente neste pedido'); end if;
  ciente := exists (select 1 from estudio_joana.ciencias c where c.projeto = pd.projeto and c.escopo = 'anexos_para_joana' and c.revogada_em is null
                      and estudio_joana._assinatura_ligada(c.assinatura, c.corpo));
  acesso := estudio_joana._membro(pd.projeto, pd.solicitante, 'conversar') is null;                                   -- A-4
  -- A-1: as N mensagens do solicitante imediatamente anteriores a esta, no mesmo pedido
  select array_agg(m.seq order by m.seq desc) into janela from (
    select e.seq from estudio_joana.eventos e where e.protocolo = pd.protocolo and e.seq < sq and e.autor = 'solicitante'
       and e.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') order by e.seq desc limit (cfg('imagens_continuidade') #>> '{}')::int) m;
  corte := coalesce((select min(x) from unnest(janela) x), sq);
  return jsonb_build_object('status', 200, 'ciencia', ciente, 'acesso', acesso,
    'max', (cfg('imagens_max') #>> '{}')::int, 'bytes_max', (cfg('imagem_bytes_max') #>> '{}')::bigint, 'detalhe', cfg('imagem_detalhe') #>> '{}',
    'anexos', coalesce((select jsonb_agg(jsonb_build_object('sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho, 'origem', a.origem,
                 'caminho', case when ciente and acesso then pd.projeto || '/' || pd.solicitante || '/' || a.sha256 end) order by a.nome, a.sha256)
               from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.seq_evento = sq), '[]'::jsonb),
    'anteriores', coalesce((select jsonb_agg(jsonb_build_object('seq', a.seq_evento, 'sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho,
                 'origem', a.origem, 'caminho', case when ciente and acesso then pd.projeto || '/' || pd.solicitante || '/' || a.sha256 end) order by a.seq_evento desc, a.nome)
               from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.seq_evento = any(coalesce(janela, '{}'))), '[]'::jsonb),
    'mais_antigas', (select count(*) from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.seq_evento < corte and a.tipo like 'image/%'));
end $$;
revoke all on function public.joana_integral_imagens(jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_imagens(jsonb) to service_role;
commit;
