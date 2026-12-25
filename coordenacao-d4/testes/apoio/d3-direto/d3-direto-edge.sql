-- Canal direto D3 → Central · DELTA 2 (integração com a Edge; parecer D3 ORD-20261219-QCNFMUUV, condições C-1..C-4 da nota 322).
-- Aplicar DEPOIS de d3-direto-tabelas.sql, sobre a base implantada (solutions-estudio @0011b75: v5.10 + JANELA/2). Só objetos NOVOS:
-- não altera public.pts_central, public.pts_api, central_ciclo, JANELA/2 nem tabela existente. Interruptor continua desligado.
--  · public.pts_d3(op, p): única porta RPC da Edge para o canal direto (publico, exportar, aplicar, executar, fora, fora_exportar);
--  · pts_hml.d3_executar(p): NUMA transação — cabeça da chave ativa, nonce, limites de estado (C-1, C-2), efeito pelas funções
--    EXISTENTES (pts_central 'fase' ou pts_api 'evento', intactas) e gravação do registro com o resultado. Se o registro não entra,
--    o efeito volta junto. Pedido recusado DEPOIS da assinatura válida também é registrado (com n e hash devolvidos);
--  · pts_hml.d3_fora_da_cadeia: pedidos de ESCRITA do emissor do D3 que entraram pelo caminho antigo (HMAC) com o canal direto ligado
--    e antes da virada (T2). Ficam marcados fora da cadeia, visíveis em d3_publico e no passo 0;
--  · pts_hml.d3_efeitos: qual evento do registro (tarefa, seq) cada pedido de evento produziu — liga o parecer C4-1 ao registro.
-- O SQL confere ESTRUTURA e ESTADO; a assinatura Ed25519, a cadeia de documentos e a forma do corpo são conferidas na Edge.
begin;
do $$ begin
  if to_regclass('pts_hml.d3_registros') is null then raise exception 'PARAR: aplique antes d3-direto-tabelas.sql'; end if;
  if to_regclass('pts_hml.d3_efeitos') is not null then raise exception 'PARAR: já instalado'; end if;
  if to_regprocedure('public.pts_central(text,jsonb)') is null or to_regprocedure('public.pts_api(text,jsonb)') is null or to_regclass('pts_hml.ordem_atividade') is null then
    raise exception 'PARAR: base sem pts_central/pts_api/ordem_atividade (esperado: v5.10)'; end if;
end $$;

create table pts_hml.d3_fora_da_cadeia (id bigserial primary key, emissor text not null, metodo text not null, rota text not null, status int not null,
  corpo_sha256 text check (corpo_sha256 ~ '^[0-9a-f]{64}$'), em timestamptz not null default now());
create table pts_hml.d3_efeitos (emissor text not null, registro_hash text primary key check (registro_hash ~ '^[0-9a-f]{64}$'), tarefa text not null, seq int not null, em timestamptz not null default now(),
  unique (tarefa, seq));
revoke all on pts_hml.d3_fora_da_cadeia, pts_hml.d3_efeitos from public, anon, authenticated;
create trigger so_acrescimo before update or delete on pts_hml.d3_fora_da_cadeia for each row execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo_t before truncate on pts_hml.d3_fora_da_cadeia for each statement execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo before update or delete on pts_hml.d3_efeitos for each row execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo_t before truncate on pts_hml.d3_efeitos for each statement execute function pts_hml._d3_so_acrescimo();

-- C4-1: o evento (tarefa, seq) vale como parecer do D3? Sem vínculo com o canal direto (caminho antigo) = true (regra de hoje);
-- com vínculo, só se o registro que o trouxe está na cadeia válida. Quem lê o parecer (situação SOL) deve consultar esta função.
create function pts_hml.d3_parecer_vale(p_tarefa text, p_seq int) returns boolean language sql stable security definer set search_path to 'pts_hml','pg_temp' as $f$
  select coalesce((select pts_hml.d3_registro_vale(e.registro_hash) from pts_hml.d3_efeitos e where e.tarefa = p_tarefa and e.seq = p_seq), true) $f$;
-- Pareceres/notas que vieram de registro em quarentena (RC-7): a tarefa volta para "aguardando auditoria" por decisão do titular.
create view pts_hml.d3_eventos_quarentena as
  select e.tarefa, e.seq, q.n, q.chave_id, q.ordem, q.hash from pts_hml.d3_efeitos e join pts_hml.d3_efeitos_quarentena q on q.hash = e.registro_hash;
revoke all on pts_hml.d3_eventos_quarentena from public, anon, authenticated;

-- Executa UM pedido do D3 cuja assinatura Ed25519 a Edge já conferiu. p = { chave_id, criado_em, n, anterior, nonce, hash, mensagem,
--   assinatura, corpo_hex, rota, ordem, sessao (resumo de 32 hex), op: 'fase'|'evento', args: {...} [, parecer: bool] [, recusa: {status, erro}] }.
-- `recusa` = a Edge recusou pela forma do corpo depois da assinatura válida: nada é executado, mas o pedido é registrado.
create function pts_hml.d3_executar(p jsonb) returns jsonb language plpgsql security definer set search_path to 'pts_hml','pg_temp' as $f$
declare c jsonb; em text; at pts_hml.d3_documentos; ult pts_hml.d3_registros; cn int; ch text; o pts_hml.ordens; r jsonb; st int; det text; op text := p->>'op';
  ini timestamptz; nposts int; nfases int; sess text; a jsonb := coalesce(p->'args', '{}'::jsonb);
begin
  perform 1 from pts_hml.config where chave = 'd3_direto' for update;      -- um pedido do D3 por vez: cabeça, limites e efeito na mesma fila
  c := pts_hml.cfg('d3_direto'); em := c->>'emissor';
  if c is null or coalesce((c->>'ativo')::boolean, false) is not true then return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  at := pts_hml.d3_chave_ativa(em);
  if at.seq is null or at.chave_id is distinct from p->>'chave_id' then return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  if abs(extract(epoch from now() - (p->>'criado_em')::timestamptz)) > 300 then return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  if op is null or op not in ('fase', 'evento') or coalesce(p->>'sessao', '') !~ '^[0-9a-f]{32}$' or coalesce(p->>'ordem', '') !~ '^ORD-[0-9]{8}-[0-9A-Z]{8}$' then
    return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  select * into ult from pts_hml.d3_registros where emissor = em and chave_id = at.chave_id order by n desc limit 1;
  cn := coalesce(ult.n, at.registros_n); ch := coalesce(ult.hash, at.registros_hash);
  -- C-3 (resposta perdida): pedido repetido ou fora da cabeça NÃO executa nada e devolve a cabeça, para a rotina conferir antes de reenviar
  if (p->>'n')::int is distinct from cn + 1 or (p->>'anterior') is distinct from ch then
    return jsonb_build_object('status', 409, 'erro', 'cadeia: n ou anterior não conferem', 'cabeca', jsonb_build_object('n', cn, 'hash', ch)); end if;
  begin insert into pts_hml.d3_nonces (emissor, nonce) values (em, p->>'nonce');
  exception when unique_violation then return jsonb_build_object('status', 409, 'erro', 'pedido repetido (nonce)', 'cabeca', jsonb_build_object('n', cn, 'hash', ch)); end;

  -- daqui em diante o pedido SEMPRE vira registro (aceito ou recusado)
  if p ? 'recusa' then st := coalesce((p->'recusa'->>'status')::int, 422); det := p->'recusa'->>'erro'; op := 'recusa';
  else
    select o2.* into o from pts_hml.ordens o2 join pts_hml.canais cc on cc.agente = o2.para and cc.emissor = em join pts_hml.emissores e on e.id = cc.emissor and e.ativo
     where o2.ordem_id = p->>'ordem' and o2.tipo <> 'controle';
    if o.id is null then st := 404; det := 'ordem inexistente ou de outro agente';
    elsif o.estado not in ('pendente', 'acionada', 'recebida', 'em_execucao') then st := 409; det := 'ordem não está aberta (' || o.estado || ')';
    elsif o.expira_em is not null and o.expira_em < now() then st := 409; det := 'ordem vencida';
    else
      -- ciclo atual da ordem = desde a emissão, o último acionamento ou a última retomada (reabertura/reacionamento REGISTRADO)
      select max(x.em) into ini from pts_hml.ordem_atividade x where x.ordem = o.id and x.fase in ('emitida', 'acionamento', 'retomada');
      select count(*), count(*) filter (where s.op = 'fase'), (array_agg(s.sessao order by s.n) filter (where s.op = 'fase' and s.resultado < 300))[1]
        into nposts, nfases, sess from pts_hml.d3_registros_situacao s
       where s.emissor = em and s.ordem = o.ordem_id and s.situacao = 'valido' and s.gravado_em >= coalesce(ini, '-infinity');
      if nposts >= 12 then st := 429; det := 'teto de 12 pedidos por ciclo da ordem';
      elsif sess is not null and sess <> p->>'sessao' then st := 403; det := 'ordem vinculada a outra sessão até reabertura ou reacionamento';   -- C-2
      elsif op = 'fase' then
        if nfases >= 5 then st := 429; det := 'teto de 5 fases por ciclo da ordem';
        else
          begin r := public.pts_central('fase', jsonb_build_object('emissor', em, 'codigo', o.ordem_id, 'fase', a->>'fase', 'detalhe', coalesce(a->>'detalhe', ''), 'sessao', a->>'sessao'));
          exception when others then r := jsonb_build_object('status', 422, 'erro', left(sqlerrm, 200)); end;
        end if;
      else
        if o.tarefa is null or a->>'tarefa' is distinct from o.tarefa then st := 403; det := 'nota só na tarefa da ordem';
        elsif coalesce((p->>'parecer')::boolean, false) and o.tipo <> 'auditar' then
          st := 403; det := 'parecer só em ordem do tipo auditar, na tarefa da própria ordem';                                               -- C4-1
        else
          begin r := public.pts_api('evento', jsonb_build_object('emissor', em, 'tarefa', a->>'tarefa', 'seq', a->'seq', 'por', a->>'por', 'em', a->>'em', 'evento', a->'evento', 'corpo_sha', a->>'corpo_sha'));
          exception when others then r := jsonb_build_object('status', 422, 'erro', left(sqlerrm, 200)); end;
        end if;
      end if;
    end if;
    if r is not null then st := coalesce((r->>'status')::int, 200); det := coalesce(r->>'erro', 'ok'); end if;
  end if;
  insert into pts_hml.d3_registros (emissor, n, anterior, hash, chave_id, mensagem, assinatura, corpo, rota, ordem, resultado, detalhe, op, sessao)
    values (em, (p->>'n')::int, p->>'anterior', p->>'hash', p->>'chave_id', p->>'mensagem', p->>'assinatura', decode(p->>'corpo_hex', 'hex'), p->>'rota', p->>'ordem', st, left(det, 300), op, p->>'sessao');
  if op = 'evento' and st < 300 and (r->>'seq') is not null then
    insert into pts_hml.d3_efeitos (emissor, registro_hash, tarefa, seq) values (em, p->>'hash', a->>'tarefa', (r->>'seq')::int); end if;
  return jsonb_build_object('status', st, 'corpo', coalesce(r, jsonb_build_object('erro', det)) - 'status', 'd3', jsonb_build_object('n', (p->>'n')::int, 'hash', p->>'hash'));
end $f$;

-- Porta RPC única da Edge (service_role). Nada aqui confere assinatura: quem chama é a Edge, depois de conferir.
create function public.pts_d3(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'pts_hml','pg_temp' as $f$
declare c jsonb := pts_hml.cfg('d3_direto'); emi text := c->>'emissor';
begin
  if c is null then return jsonb_build_object('status', 503, 'erro', 'canal direto não instalado'); end if;
  if op = 'config' then return c;
  elsif op = 'publico' then
    return pts_hml.d3_publico() || jsonb_build_object('emissor', emi, 'fora_da_cadeia', jsonb_build_object(
      'total', (select count(*) from pts_hml.d3_fora_da_cadeia f where f.emissor = emi), 'ultimo_em', (select max(f.em) from pts_hml.d3_fora_da_cadeia f where f.emissor = emi)));
  elsif op = 'exportar' then return jsonb_build_object('registros', pts_hml.d3_registros_exportar(coalesce((p->>'de')::int, 1), coalesce((p->>'ate')::int, 2000000000)));
  elsif op = 'aplicar' then return pts_hml.d3_documentos_aplicar(p->'lote');
  elsif op = 'executar' then return pts_hml.d3_executar(p);
  elsif op = 'fora' then
    -- só existe "fora da cadeia" com o canal direto LIGADO e antes da virada (T2); com ele desligado é o caminho normal de hoje
    if coalesce((c->>'ativo')::boolean, false) and not coalesce((c->>'so_ed25519')::boolean, false) and p->>'emissor' = emi then
      insert into pts_hml.d3_fora_da_cadeia (emissor, metodo, rota, status, corpo_sha256) values (emi, left(p->>'metodo', 8), left(p->>'rota', 200), (p->>'status')::int, p->>'corpo_sha256');
      return jsonb_build_object('status', 201); end if;
    return jsonb_build_object('status', 200);
  elsif op = 'fora_exportar' then
    return jsonb_build_object('fora_da_cadeia', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'metodo', f.metodo, 'rota', f.rota, 'status', f.status, 'corpo_sha256', f.corpo_sha256, 'em', f.em) order by f.id)
      from (select * from pts_hml.d3_fora_da_cadeia where emissor = emi order by id desc limit 500) f), '[]'::jsonb));
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $f$;
revoke all on function pts_hml.d3_executar(jsonb), pts_hml.d3_parecer_vale(text,int), public.pts_d3(text,jsonb) from public, anon, authenticated;
grant execute on function public.pts_d3(text,jsonb) to service_role;
commit;
select public.pts_d3('publico') as publico;
