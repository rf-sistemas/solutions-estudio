-- PTS 1.2 · registro de homologação — v3 (OD 009, Entrega 1). 12/12/2026. Desenvolvedor 1.
-- Corrige os achados da OD 008 (D3): E-M3 (parcial), E-N1, E-N2, E-N3 (decisão da Coordenação), E-N5/E-B2, E-N6, E-N7, E-N8.
-- E-N4 (SQL versionado) é resolvido pelos arquivos pts_hml_v1_validade.sql e pts_hml_v2_faltantes.sql e por supabase/ORDEM.md.
-- O PTS 1.2 não muda. Nenhuma regra de produção é tocada (schema pts_hml é só de homologação).

-- ---------- configuração ----------
insert into pts_hml.config values
 ('humanos', '["renato.couto"]'),                        -- E-N6: quem pode decidir em nome humano (R-PTS-01)
 ('limite_reprovacoes_auditoria', '3')                    -- E-N3: reprovações da auditoria contadas à parte
on conflict (chave) do nothing;

-- ---------- colunas e restrições ----------
alter table pts_hml.tarefas add column if not exists reprovacoes_auditoria int not null default 0;
alter table pts_hml.decisoes drop constraint if exists decisoes_motivo_check;
alter table pts_hml.decisoes add constraint decisoes_motivo_check check (motivo in
  ('aprovacao','limite_tentativas','limite_custo','limite_auditoria','sem_revisor','impedimento','agente_indisponivel','agente_parado'));
alter table pts_hml.decisoes drop constraint if exists decisoes_decisao_check;
alter table pts_hml.decisoes add constraint decisoes_decisao_check check (decisao in
  ('aprovada','rejeitada','liberar_nova_tentativa','cancelada','devolvida_auditoria'));

-- ---------- E-N5 / E-B2: canônico igual ao da IAP (JSON.stringify do ECMAScript) ----------
-- Número: o valor passa por double (como JSON.parse) e é escrito com as regras de Number.prototype.toString:
-- dígitos mínimos (ver o ajuste abaixo), notação exponencial abaixo de 1e-6 e a partir de 1e21,
-- -0 vira 0, inteiro acima de 2^53 é arredondado como no JavaScript, valor fora do double vira null (Infinity → null).
create or replace function pts_hml._f8(t text) returns float8 language plpgsql immutable as $$
begin return t::float8; exception when others then return null; end $$;
create or replace function pts_hml._num_js(n numeric) returns text language plpgsql immutable
set extra_float_digits = 1 as $$
declare d float8; ad float8; s text; neg boolean; m text; ex int := 0; ip text; fp text; dig text; k int; p int; e int; r text;
  q int; lo numeric; hi numeric; ok_lo boolean; ok_hi boolean; sv numeric; dl numeric; dh numeric;
begin
  begin d := n::float8; exception when others then return 'null'; end;
  if d = 'Infinity'::float8 or d = '-Infinity'::float8 or d = 'NaN'::float8 then return 'null'; end if;
  if d = 0 then return '0'; end if;
  s := d::text; neg := left(s,1) = '-'; if neg then s := substr(s,2); end if;
  if position('e' in s) > 0 then m := split_part(s,'e',1); ex := split_part(s,'e',2)::int; else m := s; end if;
  ip := split_part(m,'.',1); fp := coalesce(nullif(split_part(m,'.',2),''),'');
  dig := ip || fp; p := length(ip) + ex;                       -- valor = 0.dig × 10^p
  while left(dig,1) = '0' and length(dig) > 1 loop dig := substr(dig,2); p := p - 1; end loop;
  dig := rtrim(dig,'0'); if dig = '' then return '0'; end if;
  k := length(dig);
  -- o float8out do PostgreSQL às vezes sai com 17 dígitos quando 16 (ou menos) já identificam o mesmo double;
  -- o JavaScript sempre usa o menor número de dígitos (e, havendo dois, o mais próximo; empate, o par).
  ad := abs(d);
  for q in 1 .. k - 1 loop
    lo := substr(dig, 1, q)::numeric; hi := lo + 1;
    ok_lo := coalesce(pts_hml._f8(lo::text || 'e' || (p - q)) = ad, false);
    ok_hi := coalesce(pts_hml._f8(hi::text || 'e' || (p - q)) = ad, false);
    if ok_lo or ok_hi then
      if ok_lo and ok_hi then
        sv := (dig || 'e' || (p - k))::numeric;
        dl := abs((lo::text || 'e' || (p - q))::numeric - sv); dh := abs((hi::text || 'e' || (p - q))::numeric - sv);
        ok_hi := dh < dl or (dh = dl and hi % 2 = 0); ok_lo := not ok_hi;
      end if;
      dig := case when ok_lo then lo::text else hi::text end;
      if length(dig) > q then p := p + 1; end if;           -- 99…9 + 1 = 10…0
      dig := rtrim(dig, '0'); k := length(dig);
      exit;
    end if;
  end loop;
  if k <= p and p <= 21 then r := dig || repeat('0', p - k);
  elsif 0 < p and p <= 21 then r := substr(dig,1,p) || '.' || substr(dig,p+1);
  elsif -6 < p and p <= 0 then r := '0.' || repeat('0', -p) || dig;
  else e := p - 1;
    r := left(dig,1) || case when k > 1 then '.' || substr(dig,2) else '' end || 'e' || case when e >= 0 then '+' else '-' end || abs(e)::text;
  end if;
  return case when neg then '-' || r else r end;
end $$;
-- ordem das chaves como no JavaScript (unidades UTF-16), não por bytes UTF-8
create or replace function pts_hml._chave_utf16(t text) returns bytea language plpgsql immutable as $$
declare r bytea := ''::bytea; c int; i int; u int;
begin
  for i in 1 .. coalesce(length(t),0) loop
    c := ascii(substr(t, i, 1));
    if c < 65536 then r := r || set_byte(set_byte('\x0000'::bytea, 0, c >> 8), 1, c & 255);
    else u := c - 65536;
      r := r || set_byte(set_byte(set_byte(set_byte('\x00000000'::bytea, 0, (55296 + (u >> 10)) >> 8), 1, (55296 + (u >> 10)) & 255),
                                  2, (56320 + (u & 1023)) >> 8), 3, (56320 + (u & 1023)) & 255);
    end if;
  end loop;
  return r;
end $$;
create or replace function pts_hml._canon(v jsonb) returns text language plpgsql immutable as $$
declare t text := jsonb_typeof(v); r text;
begin
  if t = 'object' then
    select '{' || coalesce(string_agg(to_json(key)::text || ':' || pts_hml._canon(value), ',' order by pts_hml._chave_utf16(key)), '') || '}'
      into r from jsonb_each(v);
    return r;
  elsif t = 'array' then
    select '[' || coalesce(string_agg(pts_hml._canon(value), ',' order by o), '') || ']' into r
      from jsonb_array_elements(v) with ordinality as a(value, o);
    return r;
  elsif t = 'number' then
    return pts_hml._num_js(v::text::numeric);
  else
    return v::text;
  end if;
end $$;

-- ---------- E-M3: estado e contadores da tarefa só mudam junto com um evento ----------
-- Regras do gatilho (qualquer papel, inclusive o administrador do banco):
--  1) campos de origem continuam imutáveis (envelope, emissor, projeto, executor, revisor, corpo);
--  2) seq = último evento gravado; estado = estado do último evento de estado (o materializado nunca diverge da cadeia);
--  3) custo, evidências, último teste, processamento, tentativas, reprovações da auditoria, trava e validade só mudam
--     na MESMA transação em que o evento de número seq foi gravado (não há variável de sessão que destrave).
create or replace function pts_hml._evento_desta_transacao(p_tarefa text, p_seq int) returns boolean language sql stable as $$
  select exists (select 1 from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq
                  and xmin::text = (pg_current_xact_id()::text::numeric % 4294967296)::bigint::text) $$;
create or replace function pts_hml.tarefa_protegida() returns trigger language plpgsql as $$
declare v_seq int; v_estado text;
begin
  if tg_op = 'DELETE' then raise exception 'PTS: tarefa não se apaga' using errcode = '42501'; end if;
  if new.id <> old.id or new.envelope <> old.envelope or new.emissor <> old.emissor or new.projeto <> old.projeto
     or new.executor <> old.executor or new.revisor is distinct from old.revisor or new.corpo_sha256 <> old.corpo_sha256
     or new.seq < old.seq or new.criado_em <> old.criado_em or new.ambiente <> old.ambiente or new.camada <> old.camada
     or new.peso <> old.peso or new.dados_sensiveis <> old.dados_sensiveis or new.chave_idempotencia is distinct from old.chave_idempotencia then
    raise exception 'PTS: campos de origem da tarefa são imutáveis' using errcode = '42501'; end if;
  select coalesce(max(seq),0) into v_seq from pts_hml.eventos where tarefa = new.id;
  if new.seq <> v_seq then raise exception 'E-M3: seq da tarefa (%) diferente do último evento (%)', new.seq, v_seq using errcode = '42501'; end if;
  select coalesce((select dados->>'estado' from pts_hml.eventos where tarefa = new.id and tipo = 'estado' order by seq desc limit 1), 'criada') into v_estado;
  -- quem muda o estado tem de levá-lo ao estado do último evento de estado; entre a gravação do evento e a do estado
  -- (mesma transação) a linha pode ficar um passo atrás, e só nesse caso
  if new.estado <> v_estado and (new.estado <> old.estado or not pts_hml._evento_desta_transacao(new.id, new.seq)) then
    raise exception 'E-M3: estado só muda por evento (cadeia: %, pedido: %)', v_estado, new.estado using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists tarefa_protegida on pts_hml.tarefas;
create trigger tarefa_protegida before update or delete on pts_hml.tarefas for each row execute function pts_hml.tarefa_protegida();
-- qualquer UPDATE que cite estes campos (mesmo com o mesmo valor) só passa na transação que gravou o evento seq
create or replace function pts_hml.tarefa_so_por_evento() returns trigger language plpgsql as $$
begin
  if not pts_hml._evento_desta_transacao(new.id, new.seq) then
    raise exception 'E-M3: estado, custo, testes, tentativas e trava só mudam junto com um evento da tarefa' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists tarefa_so_por_evento on pts_hml.tarefas;
create trigger tarefa_so_por_evento before update of estado, bloqueio, tentativas, reprovacoes_auditoria, custo_usd, evidencias, ultimo_teste, processamento, permissao_expira
  on pts_hml.tarefas for each row execute function pts_hml.tarefa_so_por_evento();

-- eventos: só entram em sequência e com o hash certo (nada de buraco ou evento solto na cadeia)
create or replace function pts_hml.evento_coerente() returns trigger language plpgsql as $$
declare ant text; ult int;
begin
  select coalesce(max(seq),0) into ult from pts_hml.eventos where tarefa = new.tarefa;
  select sha256 into ant from pts_hml.eventos where tarefa = new.tarefa and seq = ult;
  if new.seq <> ult + 1 or new.sha256_anterior is distinct from ant
     or new.sha256 <> pts_hml.hash_evento(new.sha256_anterior, new.tarefa, new.seq, new.tipo, new.dados, new.por, new.emissor) then
    raise exception 'PTS: evento fora da cadeia (seq % depois de %)', new.seq, ult using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists evento_coerente on pts_hml.eventos;
create trigger evento_coerente before insert on pts_hml.eventos for each row execute function pts_hml.evento_coerente();

-- conferência da cadeia também confere o que está materializado na tarefa
create or replace function pts_hml.conferir_cadeia(p_tarefa text) returns jsonb language sql stable as $$
  with e as (select *, lag(sha256) over (order by seq) ant_real from pts_hml.eventos where tarefa = p_tarefa),
  c as (select count(*) n, bool_and(sha256_anterior is not distinct from ant_real
               and sha256 = pts_hml.hash_evento(sha256_anterior, tarefa, seq, tipo, dados, por, emissor)) ok,
               coalesce(max(seq),0) = count(*) cont, coalesce(max(seq),0) mx,
               (select dados->>'estado' from e e2 where e2.tipo = 'estado' order by seq desc limit 1) est,
               coalesce(sum(case when tipo = 'custo' then pts_hml.num_ou_nulo(dados->>'usd') end),0) usd,
               count(*) filter (where tipo = 'evidencia') ev from e)
  select jsonb_build_object('eventos', c.n, 'cadeia_ok', c.ok, 'seq_continua', c.cont,
    'materializado_ok', t.seq = c.mx and t.estado = coalesce(c.est,'criada') and t.custo_usd = c.usd and t.evidencias = c.ev)
  from c, pts_hml.tarefas t where t.id = p_tarefa $$;

-- ---------- utilidades ----------
create or replace function pts_hml.e_humano(p text) returns boolean language sql stable as $$
  select p in (select jsonb_array_elements_text(pts_hml.cfg('humanos'))) $$;
-- E-N1/E-N2: a entrega atual = a tentativa que começou no último em_execucao e terminou no último executada
create or replace function pts_hml._entrega_atual(p_tarefa text) returns jsonb language sql stable as $$
  with ini as (select coalesce(max(seq),0) s from pts_hml.eventos where tarefa = p_tarefa and tipo = 'estado' and dados->>'estado' = 'em_execucao'),
       fim as (select coalesce(max(seq),0) s from pts_hml.eventos where tarefa = p_tarefa and tipo = 'estado' and dados->>'estado' = 'executada'),
       t as (select revisor from pts_hml.tarefas where id = p_tarefa)
  select jsonb_build_object('inicio', ini.s, 'entrega', fim.s,
    'evidencias', (select count(*) from pts_hml.eventos where tarefa = p_tarefa and tipo = 'evidencia' and seq > ini.s),
    'teste_revisor', (select dados->>'resultado' from pts_hml.eventos, t where tarefa = p_tarefa and tipo = 'teste' and seq > fim.s
                        and por = t.revisor order by seq desc limit 1))
  from ini, fim $$;

-- ---------- eventos ----------
-- Ordem das conferências (R-OBS-1): emissor → escopo → ator → papel e regra → bloqueio → seq → relógio → gravação.
create or replace function pts_hml.registrar_evento(p_emissor text, p_tarefa text, p_seq int, p_por text, p_em timestamptz, p_evento jsonb, p_corpo_sha text)
returns jsonb language plpgsql as $$
declare e pts_hml.emissores; t pts_hml.tarefas; ex pts_hml.eventos; v_tipo text := p_evento->>'tipo'; para text; v_seq int;
  humano boolean; orq boolean; teto numeric := (pts_hml.cfg('teto_usd_tarefa'))::text::numeric;
  janela int := (pts_hml.cfg('janela_relogio_min'))::text::int; res text; usd numeric; auditor boolean; ent jsonb;
begin
  select * into e from pts_hml.emissores where id = p_emissor and ativo;
  if e.id is null then return jsonb_build_object('status',403,'erro','emissor inativo'); end if;
  select * into t from pts_hml.tarefas where id = p_tarefa for update;          -- trava: um evento por vez por tarefa
  if t.id is null or not t.projeto = any (e.projetos) then return jsonb_build_object('status',404,'erro','tarefa não encontrada'); end if;
  -- ator: só os agentes do próprio emissor; humano só pelo emissor do operador e só quem está na lista de humanos (E-N6)
  humano := e.pode_humano and not (p_por = any (e.agentes));
  if humano and not pts_hml.e_humano(p_por) then
    return jsonb_build_object('status',403,'erro','E-N6: ' || p_por || ' não está na lista de humanos que decidem'); end if;
  orq := e.pode_orquestrar and p_por = 'orquestrador';
  if not (p_por = any (e.agentes) or humano or orq) then
    return jsonb_build_object('status',403,'erro','este emissor não pode agir como ' || p_por); end if;
  auditor := pts_hml.e_auditor(p_por);
  -- R-PTS-08: permissão vencida bloqueia agentes (o humano continua podendo decidir)
  if not humano and t.permissao_expira is not null and t.permissao_expira < now() then
    return jsonb_build_object('status',403,'erro','R-PTS-08: permissão da tarefa venceu'); end if;
  -- papel e regra, antes do seq
  if v_tipo = 'estado' then
    para := p_evento->>'estado';
    -- E-N7: R-PTS-09 também na transição (tarefas herdadas com o auditor como executor/revisor não andam pelas mãos dele)
    if auditor and para is not null then return jsonb_build_object('status',403,'erro','R-PTS-09: o auditor independente não muda o estado da tarefa'); end if;
    if para = 'cancelada' and not humano then return jsonb_build_object('status',403,'erro','E-A1/R-PTS-01: só o humano cancela'); end if;
    if para = 'erro' and not (p_por = t.executor or orq) then return jsonb_build_object('status',403,'erro','E-A1: só o executor ou o orquestrador registram erro'); end if;
    if para = 'erro' and not orq and t.estado <> 'em_execucao' then return jsonb_build_object('status',422,'erro','o executor só registra erro durante a execução'); end if;
    if para in ('em_execucao','executada') and p_por <> t.executor then return jsonb_build_object('status',403,'erro','só o agente responsável'); end if;
    if para in ('em_teste','aguardando_aprovacao') and (t.revisor is null or p_por <> t.revisor or p_por = t.executor) then
      return jsonb_build_object('status',403,'erro','R-PTS-02: só o revisor, que não é o executor'); end if;
    if para in ('aprovada','rejeitada','publicada') and not humano then return jsonb_build_object('status',403,'erro','R-PTS-01: só humano'); end if;
    if para = 'atribuida' and not (orq or humano) then return jsonb_build_object('status',403,'erro','só o orquestrador ou o operador atribuem'); end if;
    if para is null or not pts_hml.transicao_ok(t.estado, para) then return jsonb_build_object('status',422,'erro', t.estado || ' → ' || coalesce(para,'?') || ' não existe'); end if;
    -- R-PTS-03 presa à entrega atual (E-N1/E-N2): teste aprovado do revisor DEPOIS da entrega e evidência DESTA tentativa
    if para = 'aguardando_aprovacao' then
      ent := pts_hml._entrega_atual(p_tarefa);
      if (ent->>'entrega')::int <= (ent->>'inicio')::int then
        return jsonb_build_object('status',422,'erro','R-PTS-03: a tentativa atual não tem entrega (executada)'); end if;
      if (ent->>'teste_revisor') is distinct from 'aprovado' then
        return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de teste aprovado do revisor registrado depois da entrega atual'); end if;
      if (ent->>'evidencias')::int = 0 then
        return jsonb_build_object('status',422,'erro','R-PTS-03: precisa de ao menos uma evidência da tentativa atual'); end if;
    end if;
    -- E-M6/E-M7/E-N3: com limite atingido, só a decisão do Renato destrava (ou o humano cancela)
    if t.bloqueio is not null and not (humano and para = 'cancelada') then
      return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio || ' — aguarda a decisão do Renato'); end if;
  elsif v_tipo = 'teste' then
    res := p_evento #>> '{testes,resultado}';
    if res is null or res not in ('aprovado','reprovado','parcial','nao_executado') then return jsonb_build_object('status',422,'erro','resultado de teste inválido'); end if;
    if p_por = t.executor then return jsonb_build_object('status',403,'erro','R-PTS-02: o executor não testa a própria entrega'); end if;
    if not (p_por = t.revisor or auditor) then return jsonb_build_object('status',403,'erro','só o revisor ou a auditoria independente registram teste'); end if;
    if (p_evento #>> '{testes,origem}') = 'auditoria_independente' and not auditor then
      return jsonb_build_object('status',403,'erro','R-PTS-10: origem auditoria_independente é só da auditoria'); end if;
    if auditor and coalesce(p_evento #>> '{testes,origem}','') <> 'auditoria_independente' then
      return jsonb_build_object('status',422,'erro','R-PTS-10: teste da auditoria precisa de origem auditoria_independente'); end if;
    if auditor and (coalesce(p_evento #>> '{testes,suite,commit}','') !~ '^[0-9a-f]{7,40}$' or coalesce(p_evento #>> '{testes,suite,repositorio}','') = '') then
      return jsonb_build_object('status',422,'erro','R-PTS-10: auditoria independente precisa de testes.suite com repositório e commit'); end if;
    if t.bloqueio is not null then return jsonb_build_object('status',423,'erro','tarefa travada: ' || t.bloqueio); end if;
  elsif v_tipo = 'custo' then
    usd := pts_hml.num_ou_nulo(p_evento #>> '{custo,usd}');
    if usd is null or usd < 0 or usd > 1000 then return jsonb_build_object('status',422,'erro','custo.usd precisa ser número entre 0 e 1000'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or orq) or auditor then return jsonb_build_object('status',403,'erro','custo só do executor, do revisor ou do orquestrador'); end if;
  elsif v_tipo = 'evidencia' then
    if coalesce(p_evento #>> '{evidencia,sha256}','') !~ '^[0-9a-f]{64}$' or coalesce(p_evento #>> '{evidencia,ref}','') = '' then
      return jsonb_build_object('status',422,'erro','evidência precisa de ref e sha256'); end if;
    if not (p_por in (t.executor, coalesce(t.revisor,'')) or auditor) then return jsonb_build_object('status',403,'erro','evidência só do executor, do revisor ou da auditoria'); end if;
  elsif v_tipo = 'modelos' then
    if coalesce(p_evento->>'processamento','') not in ('local','externo','misto','nenhum') then return jsonb_build_object('status',422,'erro','processamento inválido'); end if;
    if jsonb_typeof(coalesce(p_evento->'modelos','[]')) <> 'array' then return jsonb_build_object('status',422,'erro','modelos precisa ser lista'); end if;
    if p_por <> t.executor or auditor then return jsonb_build_object('status',403,'erro','modelos só do executor'); end if;
    if t.dados_sensiveis and (p_evento->>'processamento') in ('externo','misto') then
      return jsonb_build_object('status',422,'erro','R-PTS-04: dado sensível com processamento externo'); end if;
  elsif v_tipo = 'nota' then
    if coalesce(p_evento->>'texto','') = '' then return jsonb_build_object('status',422,'erro','nota sem texto'); end if;
  else
    return jsonb_build_object('status',422,'erro','tipo de evento desconhecido');
  end if;
  -- ordem
  if p_seq <= t.seq then
    select * into ex from pts_hml.eventos where tarefa = p_tarefa and seq = p_seq;
    return jsonb_build_object('status',409,'seq',t.seq,'idempotente', ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null,
      'erro', case when ex.corpo_sha256 is not distinct from p_corpo_sha and p_corpo_sha is not null then null else 'fora de ordem: o próximo seq é ' || (t.seq+1) end);
  end if;
  if p_seq <> t.seq + 1 then return jsonb_build_object('status',409,'seq',t.seq,'erro','fora de ordem: o próximo seq é ' || (t.seq+1)); end if;
  if p_em is null or abs(extract(epoch from (now() - p_em))) > janela * 60 then
    return jsonb_build_object('status',422,'erro','relógio do evento fora da janela de ' || janela || ' min'); end if;
  -- gravação e orquestração
  if v_tipo = 'estado' then
    v_seq := pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado', para, 'obs', p_evento->'obs'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set estado = para where id = p_tarefa;
    if para = 'atribuida' then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, case when t.tentativas + t.reprovacoes_auditoria > 0 then 'corrigir' else 'executar' end, jsonb_build_object('tentativa', t.tentativas + 1));
    elsif para = 'executada' then
      if t.revisor is null then insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'sem_revisor', 'Entrega sem revisor definido (R-PTS-02).');
      else insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.revisor, p_tarefa, 'auditar', jsonb_build_object('tentativa', t.tentativas + 1)); end if;
    elsif para = 'aguardando_aprovacao' then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'aprovacao', 'Teste aprovado com evidência da entrega atual. Aprovar ou rejeitar.');
    elsif para = 'erro' then
      perform pts_hml._apos_falha(p_tarefa, jsonb_build_object('motivo', coalesce(p_evento->>'obs','erro registrado por ' || p_por)));
    end if;
  elsif v_tipo = 'teste' then
    v_seq := pts_hml._gravar(p_tarefa, 'teste', p_evento->'testes', p_por, p_emissor, p_em, p_corpo_sha);
    if not auditor then update pts_hml.tarefas set ultimo_teste = res where id = p_tarefa; end if;
    if res in ('reprovado','parcial') and auditor then
      -- E-N3 (decisão da Coordenação, R-PTS-09 vigente): a reprovação da auditoria devolve para correção
      -- sem consumir tentativa de execução; contagem própria com limite (sem ciclo infinito).
      if t.estado in ('executada','em_teste','aguardando_aprovacao') then
        perform pts_hml._apos_reprovacao_auditoria(p_tarefa, p_evento->'testes', p_por);
      end if;
    elsif res in ('reprovado','parcial') and t.estado in ('em_teste','executada') then
      perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','erro','obs','teste ' || res || ' por ' || p_por || ' — devolvido ao responsável'), 'orquestrador', 'solutions-estudio', now(), null);
      update pts_hml.tarefas set estado = 'erro' where id = p_tarefa;
      perform pts_hml._apos_falha(p_tarefa, p_evento->'testes');
    end if;
  elsif v_tipo = 'custo' then
    v_seq := pts_hml._gravar(p_tarefa, 'custo', p_evento->'custo', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set custo_usd = custo_usd + usd where id = p_tarefa;
    if t.custo_usd + usd > teto and t.bloqueio is null then          -- E-M7: o teto trava a tarefa
      update pts_hml.tarefas set bloqueio = 'limite_custo' where id = p_tarefa;
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_custo', 'Custo acumulado US$ ' || (t.custo_usd + usd) || ' passou do teto US$ ' || teto || '.');
    end if;
  elsif v_tipo = 'evidencia' then
    v_seq := pts_hml._gravar(p_tarefa, 'evidencia', p_evento->'evidencia', p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set evidencias = evidencias + 1 where id = p_tarefa;
  elsif v_tipo = 'modelos' then
    v_seq := pts_hml._gravar(p_tarefa, 'modelos', jsonb_build_object('processamento', p_evento->'processamento', 'modelos', p_evento->'modelos'), p_por, p_emissor, p_em, p_corpo_sha);
    update pts_hml.tarefas set processamento = p_evento->>'processamento' where id = p_tarefa;
  else
    v_seq := pts_hml._gravar(p_tarefa, 'nota', jsonb_build_object('texto', left(p_evento->>'texto', 4000)), p_por, p_emissor, p_em, p_corpo_sha);
  end if;
  select * into t from pts_hml.tarefas where id = p_tarefa;
  return jsonb_build_object('status',201,'seq',v_seq,'seq_atual',t.seq,'estado',t.estado);
end $$;

-- E-N3: reprovação da auditoria independente → devolve ao executor para correção sem consumir tentativa de execução.
-- Contagem separada (tarefas.reprovacoes_auditoria). Ao atingir o limite, trava (limite_auditoria) e chama o Renato.
create or replace function pts_hml._apos_reprovacao_auditoria(p_tarefa text, p_testes jsonb, p_por text) returns void language plpgsql as $$
declare t pts_hml.tarefas; lim int := coalesce((pts_hml.cfg('limite_reprovacoes_auditoria'))::text::int, 3); est_antes text;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa; est_antes := t.estado;
  -- a aprovação pendente perde o objeto: fecha a decisão aberta (não é decisão humana; fica registrado quem e por quê)
  if est_antes = 'aguardando_aprovacao' then
    update pts_hml.decisoes set decidido_em = now(), decisao = 'devolvida_auditoria', por = 'orquestrador'
     where tarefa = p_tarefa and motivo = 'aprovacao' and decidido_em is null;
  end if;
  perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','erro','obs','reprovado pela auditoria independente (' || p_por || ') — devolvido para correção; não consome tentativa de execução'),
    'orquestrador', 'solutions-estudio', now(), null);
  update pts_hml.tarefas set estado = 'erro', reprovacoes_auditoria = reprovacoes_auditoria + 1 where id = p_tarefa returning * into t;
  if t.reprovacoes_auditoria >= lim then
    update pts_hml.tarefas set bloqueio = 'limite_auditoria' where id = p_tarefa and bloqueio is null;
    insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (p_tarefa, 'limite_auditoria',
      'A auditoria independente reprovou ' || t.reprovacoes_auditoria || ' vezes (limite ' || lim || '). Liberar nova rodada, cancelar ou rejeitar.');
  elsif t.bloqueio is null then
    perform pts_hml._gravar(p_tarefa, 'estado', jsonb_build_object('estado','atribuida','obs','correção pedida pela auditoria independente (' || t.reprovacoes_auditoria || ' de ' || lim || ')'),
      'orquestrador', 'solutions-estudio', now(), null);
    update pts_hml.tarefas set estado = 'atribuida' where id = p_tarefa;
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (t.executor, p_tarefa, 'corrigir',
      jsonb_build_object('tentativa', t.tentativas + 1, 'origem', 'auditoria_independente', 'reprovacao_auditoria', t.reprovacoes_auditoria,
                         'limite_auditoria', lim, 'falhas', p_testes));
  end if;
end $$;

-- decisão humana: só quem está na lista de humanos (E-N6); o evento vem antes das mudanças de contador (E-M3)
create or replace function pts_hml.decidir(p_decisao bigint, p_resultado text, p_por text, p_motivo text) returns jsonb language plpgsql as $$
declare d pts_hml.decisoes; r jsonb; t pts_hml.tarefas; v_seq int;
begin
  if not pts_hml.e_humano(p_por) then return jsonb_build_object('status',403,'erro','E-N6: ' || coalesce(p_por,'?') || ' não está na lista de humanos que decidem'); end if;
  select * into d from pts_hml.decisoes where id = p_decisao for update;
  if d.id is null or d.decidido_em is not null then return jsonb_build_object('status',409,'erro','decisão inexistente ou já tomada'); end if;
  select * into t from pts_hml.tarefas where id = d.tarefa for update;
  if p_resultado = 'cancelada' then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado','cancelada','obs',p_motivo), null);
  elsif d.motivo = 'aprovacao' and p_resultado in ('aprovada','rejeitada') then
    r := pts_hml.registrar_evento('solutions-estudio-operador', d.tarefa, t.seq + 1, p_por, now(), jsonb_build_object('tipo','estado','estado',p_resultado,'obs',p_motivo), null);
  elsif p_resultado = 'liberar_nova_tentativa' and d.motivo in ('limite_tentativas','limite_custo','limite_auditoria','agente_indisponivel','agente_parado','impedimento') then
    -- primeiro o evento (nota do humano), depois a liberação na mesma transação
    v_seq := pts_hml._gravar(d.tarefa, 'nota', jsonb_build_object('texto', 'Decisão ' || d.id || ' (' || d.motivo || '): liberado por ' || p_por || ' — ' || coalesce(p_motivo,'')),
                             p_por, 'solutions-estudio-operador', now(), null);
    update pts_hml.tarefas set bloqueio = null,
      tentativas = case when d.motivo = 'limite_tentativas' then 0 else tentativas end,
      reprovacoes_auditoria = case when d.motivo = 'limite_auditoria' then 0 else reprovacoes_auditoria end
     where id = d.tarefa;
    if t.estado = 'erro' then
      r := pts_hml.registrar_evento('solutions-estudio', d.tarefa, v_seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','estado','estado','atribuida','obs','liberado por ' || p_por), null);
    else
      r := jsonb_build_object('status',201,'seq',v_seq,'seq_atual',v_seq,'estado',t.estado);
    end if;
  else return jsonb_build_object('status',422,'erro','decisão não cabe neste caso'); end if;
  if (r->>'status')::int <> 201 then raise exception 'decisão não aplicada: %', r::text using errcode = 'P0001'; end if;
  update pts_hml.decisoes set decidido_em = now(), decisao = p_resultado, por = p_por where id = p_decisao;
  return r;
end $$;

-- ---------- E-N8: a chave de selo do Estúdio não sai do banco ----------
-- O agente de teste deixa de ler 'pts_hml_hmac:solutions-estudio:k1'; pede ao banco para conferir o selo da mensagem do motor.
create or replace function pts_hml.conferir_selo_estudio(p_msg jsonb) returns boolean language plpgsql stable security definer as $$
declare seg text; i jsonb := p_msg->'integridade';
begin
  if i is null or i->>'emissor' <> 'solutions-estudio' or coalesce(i->>'chave_id','') = '' then return false; end if;
  select s.decrypted_secret into seg from pts_hml.chaves k join vault.decrypted_secrets s on s.name = k.vault_nome
   where k.emissor = 'solutions-estudio' and k.chave_id = i->>'chave_id' and k.ativa;
  if seg is null then return false; end if;
  return encode(extensions.hmac(convert_to(pts_hml._canon(p_msg - 'integridade'),'UTF8'), convert_to(seg,'UTF8'), 'sha256'),'hex') = i->>'assinatura';
end $$;

create or replace function public.pts_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, extensions, pg_catalog as $$
declare r jsonb; e record; t pts_hml.tarefas; c record;
begin
  if op = 'inicio' then
    select id, agentes, projetos into e from pts_hml.emissores
      where token_sha256 = p->>'token_sha256' and ativo and (expira_em is null or expira_em > now());
    return jsonb_build_object(
      'emissor', case when e.id is null then null else jsonb_build_object('id', e.id, 'agentes', to_jsonb(e.agentes), 'projetos', to_jsonb(e.projetos)) end,
      'n', pts_hml.consumir_taxa(case when e.id is null then 'anon:' || coalesce(p->>'ip','?') else 'em:' || e.id end,
                                 case when e.id is null then (pts_hml.cfg('taxa_min_anonimo'))::text::int else (pts_hml.cfg('taxa_min_emissor'))::text::int end),
      'limite', case when e.id is null then pts_hml.cfg('taxa_min_anonimo') else pts_hml.cfg('taxa_min_emissor') end);
  elsif op = 'chave' then
    select k.origem, k.env_nome, s.decrypted_secret seg into c from pts_hml.chaves k left join vault.decrypted_secrets s on s.name = k.vault_nome
     where k.emissor = p->>'emissor' and k.chave_id = p->>'chave_id' and k.ativa;
    if c.origem is null then return null; end if;
    return jsonb_build_object('origem', c.origem, 'env_nome', c.env_nome, 'seg', case when c.origem = 'vault' then c.seg end);
  elsif op = 'criar' then
    return pts_hml.criar_tarefa(p->>'emissor', p->>'idem', p->'envelope', p->>'corpo_sha');
  elsif op = 'evento' then
    return pts_hml.registrar_evento(p->>'emissor', p->>'tarefa', (p->>'seq')::int, p->>'por', (p->>'em')::timestamptz, p->'evento', p->>'corpo_sha');
  elsif op = 'tarefa' then
    select * into t from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'));
    if t.id is null then return null; end if;
    return jsonb_build_object('tarefa', t.id, 'estado', t.estado, 'seq', t.seq, 'proximo_seq', t.seq + 1, 'executor', t.executor, 'revisor', t.revisor,
      'tentativas', t.tentativas, 'reprovacoes_auditoria', t.reprovacoes_auditoria, 'custo_usd', t.custo_usd, 'bloqueio', t.bloqueio, 'envelope', t.envelope,
      'eventos', (select coalesce(jsonb_agg(jsonb_build_object('seq',v.seq,'tipo',v.tipo,'dados',v.dados,'por',v.por,'emissor',v.emissor,
                   'em_cliente',v.em_cliente,'gravado_em',v.gravado_em,'sha256',v.sha256) order by v.seq), '[]') from pts_hml.eventos v where v.tarefa = t.id),
      'cadeia', pts_hml.conferir_cadeia(t.id));
  elsif op = 'listar' then
    return jsonb_build_object('tarefas', coalesce((select jsonb_agg(to_jsonb(x) order by x.atualizado_em desc) from (
      select id, projeto, estado, seq, executor, revisor, camada, processamento, peso, tentativas, reprovacoes_auditoria, custo_usd, bloqueio, atualizado_em
        from pts_hml.tarefas where projeto in (select jsonb_array_elements_text(p->'projetos'))
         and (coalesce(p->>'estado','') = '' or estado = p->>'estado') and (coalesce(p->>'projeto','') = '' or projeto = p->>'projeto')
       order by atualizado_em desc limit 200) x), '[]'));
  elsif op = 'caixa' then
    return jsonb_build_object('itens', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
      select c2.id, c2.agente, c2.tarefa, c2.motivo, c2.dados, c2.criado_em, t2.estado, t2.seq as seq_atual
        from pts_hml.caixa c2 join pts_hml.tarefas t2 on t2.id = c2.tarefa
       where c2.recebido_em is null and c2.agente in (select jsonb_array_elements_text(p->'agentes'))
         and t2.projeto in (select jsonb_array_elements_text(p->'projetos')) order by c2.id limit 100) x), '[]'));
  elsif op = 'recebido' then
    update pts_hml.caixa set recebido_em = now(), encerrado = 'recebido pelo agente'
     where id = (p->>'id')::bigint and recebido_em is null and agente in (select jsonb_array_elements_text(p->'agentes')) returning jsonb_build_object('ok', true, 'id', id) into r;
    return r;
  elsif op = 'batimento' then
    with u as (update pts_hml.agentes set ultimo_batimento = now(), situacao = 'disponivel' where emissor = p->>'emissor' returning id)
    select coalesce(jsonb_agg(id), '[]') into r from u;
    return jsonb_build_object('ok', true, 'agentes', r);
  elsif op = 'agentes' then
    return jsonb_build_object('agentes', coalesce((select jsonb_agg(jsonb_build_object('id',id,'modo',modo,'ativo',ativo,'situacao',situacao,'ultimo_batimento',ultimo_batimento) order by id)
      from pts_hml.agentes where emissor = p->>'emissor'), '[]'));
  elsif op = 'arquivo_pre' then
    if not exists (select 1 from pts_hml.tarefas where id = p->>'tarefa' and projeto in (select jsonb_array_elements_text(p->'projetos'))) then return null; end if;
    return jsonb_build_object('max', pts_hml.cfg('arquivo_max_bytes'),
      'caminho', (select caminho from pts_hml.arquivos where tarefa = p->>'tarefa' and sha256 = p->>'sha256'));
  elsif op = 'arquivo' then
    insert into pts_hml.arquivos (sha256, tarefa, nome, caminho, bytes, emissor)
      values (p->>'sha256', p->>'tarefa', p->>'nome', p->>'caminho', (p->>'bytes')::int, p->>'emissor') on conflict do nothing;
    return jsonb_build_object('ok', true);
  elsif op = 'log' then
    insert into pts_hml.api_log (emissor, metodo, rota, status, ms, erro)
      values (p->>'emissor', p->>'metodo', left(p->>'rota', 200), (p->>'status')::int, (p->>'ms')::int, left(p->>'erro', 300));
    return null;
  elsif op = 'segredo_agente_teste' then
    -- E-N8: só as credenciais dos próprios emissores de teste; a chave de selo do Estúdio não sai mais do banco
    if p->>'nome' not in ('pts_hml_token:teste-executor','pts_hml_hmac:teste-executor:k1','pts_hml_token:teste-revisor',
                          'pts_hml_hmac:teste-revisor:k1') then return null; end if;
    return to_jsonb((select decrypted_secret from vault.decrypted_secrets where name = p->>'nome'));
  elsif op = 'conferir_selo_estudio' then
    -- E-N8: quem recebe mensagem do motor pede ao banco a conferência; a resposta é só sim/não
    return to_jsonb(pts_hml.conferir_selo_estudio(p->'mensagem'));
  end if;
  raise exception 'pts_api: operação desconhecida' using errcode = '22023';
end $$;
revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;

-- ---------- Entrega 2: a IAP é acionada por webhook no ia-orquestrador (contrato protocolo/CONTRATO-ACIONAMENTO-IAP.md) ----------
-- Continua INATIVA: falta implantar a IAP (custo a autorizar) e trocar as chaves. A ativação é o passo 5 do contrato.
update pts_hml.agentes set modo = 'webhook', endpoint = null, ativo = false,
  obs = 'IAP do D2: webhook selado → https://<projeto-iap>.supabase.co/functions/v1/ia-orquestrador/ia/v1/acionamento (CONTRATO-ACIONAMENTO-IAP.md). Inativo até a implantação e a troca de chaves.'
 where id = 'ia-propria';

-- ---------- fecho: search_path fixo e permissões ----------
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pts_hml' loop
   execute format('alter function %s set search_path = pts_hml, extensions, pg_catalog', f.sig);
 end loop; end $$;
alter function pts_hml._num_js(numeric) set extra_float_digits = 1;
revoke all on all functions in schema pts_hml from public, anon, authenticated;
revoke all on all tables in schema pts_hml from public, anon, authenticated;
