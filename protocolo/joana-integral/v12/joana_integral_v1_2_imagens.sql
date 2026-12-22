-- Joana integral v1.2 · prints e imagens na comunicação rápida (TSK-20261221-EPWFC3) — D1, 21/12/2026. PROPOSTA, NÃO APLICADA.
-- Base: v1.1 implantada (joana_integral_trava presente). Só acrescenta: 3 chaves de configuração e UMA função de leitura.
-- Vínculo: só vão ao modelo as imagens gravadas NA MESMA mensagem (anexos.seq_evento = seq), do MESMO pedido e do solicitante dele,
-- caminho do Storage montado como a op 'anexo' do D4 (projeto/solicitante/sha256); os bytes são conferidos pelo SHA-256 na função.
-- Privacidade: exige a MESMA ciência do Renato que o D4 já exige para anexos irem à Joana (B-3, 'anexos_para_joana', assinada).
-- Sem ciência: nenhum byte sai; a Joana recebe só "há N imagem(ns) que não pude abrir" e diz isso — não adivinha.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_trava(text,jsonb)') is null then raise exception 'v1.1 ausente: nada aplicado'; end if;
end $$;
insert into joana_memoria.config (chave, valor, por) values
  ('imagens_max', '4', 'd1-v1.2'),                 -- por mensagem (o D4 aceita até 10); as demais são citadas, não enviadas
  ('imagem_bytes_max', '10485760', 'd1-v1.2'),     -- 10 MB por imagem
  ('imagem_detalhe', '"high"', 'd1-v1.2')          -- leitura de textos pequenos, círculos e setas
on conflict (chave) do nothing;

create or replace function public.joana_integral_imagens(p jsonb) returns jsonb language plpgsql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; ciente boolean; sq bigint;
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
  return jsonb_build_object('status', 200, 'ciencia', ciente,
    'max', (cfg('imagens_max') #>> '{}')::int, 'bytes_max', (cfg('imagem_bytes_max') #>> '{}')::bigint, 'detalhe', cfg('imagem_detalhe') #>> '{}',
    'anexos', coalesce((select jsonb_agg(jsonb_build_object('sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho, 'origem', a.origem,
                 'caminho', case when ciente then pd.projeto || '/' || pd.solicitante || '/' || a.sha256 end) order by a.nome, a.sha256)
               from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.seq_evento = sq), '[]'::jsonb));
end $$;
revoke all on function public.joana_integral_imagens(jsonb) from public, anon, authenticated;
commit;
