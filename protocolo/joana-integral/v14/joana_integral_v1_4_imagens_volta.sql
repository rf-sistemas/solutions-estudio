-- Volta da v1.4: a consulta de imagens da v1.2 (texto idêntico), sem continuidade nem conferência de acesso. A função v1.4 continua
-- funcionando com ela (sem 'anteriores'/'acesso' trata como antes); para voltar a função, republicar a v1.3.
begin;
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
grant execute on function public.joana_integral_imagens(jsonb) to service_role;
delete from joana_memoria.config where chave = 'imagens_continuidade';
commit;
