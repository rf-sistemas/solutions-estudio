-- Joana integral v1.5 · compatível com o D4 v5.5 (375f6f1) e com o canal v4 em uso (TSK-20261221-EPWFC3) — D1, 21/12/2026. PROPOSTA, NÃO APLICADA.
-- Ordem: v1.4 (no ar no TST) → v1.5 (SQL) → função v1.5. Serve nas DUAS situações, sem reinstalar nada: o que é do D4 v5.5 é conferido
-- NA HORA DE CADA CHAMADA (to_regclass/to_regprocedure), então o D4 v5.5 pode ser aplicado antes ou depois desta versão.
--   1. Anexos POR MENSAGEM: com estudio_joana.anexos_mensagens (D4 v5.5) o mesmo print reenviado noutra mensagem do pedido é da mensagem
--      nova; sem ela (v4) vale anexos.seq_evento, como hoje.
--   2. Respondida por mensagem: com o recebimento do D4 v5.5 (estudio_joana.mensagem_respondida) a fonte é a linha da caixa; a regra
--      antiga (resposta sem vínculo cobre a última mensagem antes dela) só vale onde não há linha de recebimento (v4).
--   4. N-1 (parecer D3 ff8a467): imagem de mensagem ANTERIOR à ciência ativa não sai, nem nesta mensagem nem pela continuidade.
--      N-2 fica na função (imagens.mjs): a consulta devolve o texto da mensagem para ela saber se a pessoa fala de um print NOVO.
--   v0.2 (achado do D4 para o D1): a contagem de anexos da mensagem enviada ao ChatGPT passa a ser por mensagem.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_imagens(jsonb)') is null or to_regprocedure('joana_memoria._idem(text,bigint)') is null
     or position('imagens_continuidade' in pg_get_functiondef('public.joana_integral_imagens(jsonb)'::regprocedure)) = 0 then
    raise exception 'v1.4 ausente: nada aplicado'; end if;
end $$;

-- anexos de UMA mensagem: vínculo próprio (D4 v5.5) + a 1ª mensagem do arquivo (v4). Só sha256; os dados vêm de estudio_joana.anexos.
create or replace function joana_memoria._anexos_da_mensagem(p_protocolo text, p_seq bigint) returns setof text language plpgsql stable
  security definer set search_path = joana_memoria, public, pg_temp as $$
begin
  return query select a.sha256 from estudio_joana.anexos a where a.protocolo = p_protocolo and a.seq_evento = p_seq;
  if to_regclass('estudio_joana.anexos_mensagens') is not null then
    return query execute 'select v.sha256 from estudio_joana.anexos_mensagens v where v.protocolo = $1 and v.seq_evento = $2
                            and not exists (select 1 from estudio_joana.anexos a where a.protocolo = $1 and a.sha256 = v.sha256 and a.seq_evento = $2)'
      using p_protocolo, p_seq;
  end if;
end $$;
revoke all on function joana_memoria._anexos_da_mensagem(text, bigint) from public, anon, authenticated;

-- C-3 (v1.3) + D4 v5.5: respondida POR MENSAGEM
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language plpgsql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
declare caixa boolean; r boolean;
begin
  -- ligada a ESTA mensagem (responde_a ou o idem da integral para ela): vale nos dois canais
  if exists (select 1 from estudio_joana.eventos x where x.protocolo = p_protocolo and x.tipo = 'resposta_joana' and x.seq > p_seq
               and (x.dados->>'responde_a' = p_seq::text or x.fonte = 'responder:' || joana_memoria._idem(p_protocolo, p_seq))) then return true; end if;
  -- D4 v5.5: a caixa diz por mensagem (resposta sem vínculo cobre só o que chegou até a hora de origem dela)
  if to_regprocedure('estudio_joana.mensagem_respondida(text,bigint)') is not null then
    execute 'select exists (select 1 from estudio_joana.recebimento rc where rc.protocolo = $1 and rc.evento = $2)' into caixa using p_protocolo, p_seq;
    if caixa then execute 'select estudio_joana.mensagem_respondida($1, $2)' into r using p_protocolo, p_seq; return r; end if;
  end if;
  -- v4 (como a v1.3): resposta sem vínculo cobre a última mensagem do solicitante antes dela
  return exists (select 1 from estudio_joana.eventos x where x.protocolo = p_protocolo and x.tipo = 'resposta_joana' and x.seq > p_seq
                   and coalesce(x.dados->>'responde_a', '') = '' and x.fonte not like 'responder:jin-%'
                   and not exists (select 1 from estudio_joana.eventos m where m.protocolo = p_protocolo and m.autor = 'solicitante'
                                     and m.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') and m.seq > p_seq and m.seq < x.seq));
end $$;

create or replace function public.joana_integral_imagens(p jsonb) returns jsonb language plpgsql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; ciente boolean; acesso boolean; sq bigint; janela bigint[]; corte bigint; desde timestamptz;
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
  -- N-1: a ciência vale a partir de quando foi registrada (a mais antiga das ativas); imagem de mensagem anterior a ela não sai
  select min(c.em) into desde from estudio_joana.ciencias c where c.projeto = pd.projeto and c.escopo = 'anexos_para_joana' and c.revogada_em is null
     and estudio_joana._assinatura_ligada(c.assinatura, c.corpo);
  ciente := desde is not null;
  acesso := estudio_joana._membro(pd.projeto, pd.solicitante, 'conversar') is null;                                   -- A-4
  select array_agg(m.seq order by m.seq desc) into janela from (                                                       -- A-1
    select e.seq from estudio_joana.eventos e where e.protocolo = pd.protocolo and e.seq < sq and e.autor = 'solicitante'
       and e.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') order by e.seq desc limit (cfg('imagens_continuidade') #>> '{}')::int) m;
  corte := coalesce((select min(x) from unnest(janela) x), sq);
  return jsonb_build_object('status', 200, 'ciencia', ciente, 'acesso', acesso, 'versao', 'v1.5',
    'vinculo_por_mensagem', to_regclass('estudio_joana.anexos_mensagens') is not null,
    'texto', left(coalesce(ev.texto, ''), 1000),                                                                      -- N-2 (lido na função)
    'max', (cfg('imagens_max') #>> '{}')::int, 'bytes_max', (cfg('imagem_bytes_max') #>> '{}')::bigint, 'detalhe', cfg('imagem_detalhe') #>> '{}',
    'anexos', coalesce((select jsonb_agg(jsonb_build_object('sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho, 'origem', a.origem,
                 'antes_da_ciencia', ciente and ev.em < desde,
                 'caminho', case when ciente and acesso and ev.em >= desde then pd.projeto || '/' || pd.solicitante || '/' || a.sha256 end) order by a.nome, a.sha256)
               from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.sha256 in (select _anexos_da_mensagem(pd.protocolo, sq))), '[]'::jsonb),
    'anteriores', coalesce((select jsonb_agg(jsonb_build_object('seq', m.seq, 'sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho,
                 'origem', a.origem, 'antes_da_ciencia', ciente and m.em < desde,
                 'caminho', case when ciente and acesso and m.em >= desde then pd.projeto || '/' || pd.solicitante || '/' || a.sha256 end) order by m.seq desc, a.nome)
               from estudio_joana.eventos m join estudio_joana.anexos a on a.protocolo = m.protocolo
              where m.protocolo = pd.protocolo and m.seq = any(coalesce(janela, '{}')) and a.sha256 in (select _anexos_da_mensagem(pd.protocolo, m.seq))), '[]'::jsonb),
    'mais_antigas', (select count(*) from estudio_joana.eventos m join estudio_joana.anexos a on a.protocolo = m.protocolo
                      where m.protocolo = pd.protocolo and m.seq < corte and m.autor = 'solicitante' and a.tipo like 'image/%'
                        and a.sha256 in (select _anexos_da_mensagem(pd.protocolo, m.seq))));
end $$;
revoke all on function public.joana_integral_imagens(jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_imagens(jsonb) to service_role;

-- v0.2 (achado do D4 v5.5 para o D1): a mensagem que vai ao ChatGPT conta os anexos DELA (o mesmo print reenviado não mostra 0)
do $$ declare d text := pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure);
  velho constant text := '(select count(*) from estudio_joana.anexos x where x.protocolo = ev.protocolo and x.seq_evento = ev.seq)';
  novo constant text := '(select count(*) from joana_memoria._anexos_da_mensagem(ev.protocolo, ev.seq))';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'v0.2: a contagem de anexos não é a conferida; nada aplicado'; end if;
  execute replace(d, velho, novo);
end $$;
commit;
