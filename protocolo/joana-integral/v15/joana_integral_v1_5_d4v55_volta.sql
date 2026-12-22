-- VOLTA da Joana integral v1.5 → v1.4 (D1, 21/12/2026). Devolve a consulta de imagens da v1.4, a _respondida da v1.3 e a contagem da v0.2.
-- Nada de dados é tocado. Ordem: republicar a função v1.4 (a34eacb) e rodar este arquivo (ou o contrário: a função v1.4 não usa nada da v1.5).
begin;
-- _respondida da v1.3 (create or replace troca a linguagem; mesma assinatura)
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
  select exists (
    select 1 from estudio_joana.eventos r
     where r.protocolo = p_protocolo and r.tipo = 'resposta_joana' and r.seq > p_seq
       and ( r.dados->>'responde_a' = p_seq::text
          or r.fonte = 'responder:' || joana_memoria._idem(p_protocolo, p_seq)
          or ( coalesce(r.dados->>'responde_a', '') = '' and r.fonte not like 'responder:jin-%'
               and not exists (select 1 from estudio_joana.eventos m where m.protocolo = p_protocolo and m.autor = 'solicitante'
                                 and m.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') and m.seq > p_seq and m.seq < r.seq)))) $$;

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
do $$ declare d text := pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure);
  novo constant text := '(select count(*) from estudio_joana.anexos x where x.protocolo = ev.protocolo and x.seq_evento = ev.seq)';
  velho constant text := '(select count(*) from joana_memoria._anexos_da_mensagem(ev.protocolo, ev.seq))';
begin
  if position(velho in d) > 0 then execute replace(d, velho, novo); end if;
end $$;
drop function if exists joana_memoria._anexos_da_mensagem(text, bigint);
commit;
