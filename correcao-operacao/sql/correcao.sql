begin;
-- Correção dos três achados do D1 e de RV-1 a RV-3 do D3 na v29 (D8, 25/12/2026), sobre identificacao-operacao/sql/operacao.sql (901d284). PROPOSTA, NÃO APLICADA.
-- Troca o corpo de seis funções de joana_op e cria duas, só de leitura. Não muda tabela, dado, permissão, a Central nem função de fora de joana_op. Volta: volta.sql.
-- Só entra sobre o texto exato de 901d284. Aplicada duas vezes, ou sobre outra versão, para sem mudar nada.
do $$ declare v text; begin
  select string_agg(proname || ':' || md5(prosrc), ' ' order by proname) into v from pg_proc where pronamespace = to_regnamespace('joana_op') and proname in ('sanear','fila','abrir','concluir','falhar','porta');
  if v is distinct from 'abrir:5552189db8b0f22e700da0a3cd42335b concluir:7e1151635a5105731a4c2150f1c27c2c falhar:75de6dad2b31a30062f6f8a63c591fd3 fila:949a3221fd19802a8220a7076cebfeb2 porta:10f8c210a78de6c7eb9d2373d62129d1 sanear:7789926f3bd82cd87a25804b1e8d631b' then raise exception 'PARAR: joana_op não é a de 901d284 (ou a correção já está aplicada)'; end if;
end $$;

-- a ordem reservada por uma operação, como está agora na Central. acionar_pendente = gravada, viva e nunca acionada: pode ser continuada sem emitir outra.
-- acionamento 'sem confirmação' = a Central registrou o acionamento e não sabe se o canal recebeu: não se repete daqui; a vigia da Central já trata
create function joana_op.ordem_situacao(p_id text) returns jsonb language plpgsql stable as $$ begin
  return (select jsonb_build_object('codigo', o.ordem_id, 'estado', o.estado, 'expira_em', o.expira_em, 'vencida', coalesce(o.expira_em <= now(), false),
      'acionamento', case when a.id is null then 'nenhum' when a.resultado = 'aceito' then 'aceito' when a.resultado = 'falhou' then 'falhou' else 'sem confirmação' end,
      'acionar_pendente', o.estado = 'pendente' and a.id is null and not o.reacionar and coalesce(o.expira_em > now(), true))
    from pts_hml.ordens o left join lateral (select id, resultado from pts_hml.acionamentos_central where ordem = o.id order by id desc limit 1) a on true where o.ordem_id = p_id); end $$;
revoke all on function joana_op.ordem_situacao(text) from public;
-- escritas que não gravam e concluem juntas: interrompidas, podem ter gravado. Onde a Joana confere antes de retomar
create function joana_op.conferir_em(p_ferramenta text) returns text language sql immutable as $$ select case p_ferramenta when 'registrar_demanda' then 'demandas' when 'registrar_achado' then 'auditorias' when 'propor_regra' then 'minhas_propostas'
  when 'comentar_demanda' then 'demanda_detalhe' when 'memoria_propor' then 'memoria_pendentes' when 'memoria_transferir' then 'memoria_pendentes' end $$;
revoke all on function joana_op.conferir_em(text) from public;

-- também a que já tinha sido dada como interrompida ou parcial, se a ordem reservada apareceu depois (o banco gravou tarde, a Edge já tinha desistido)
create or replace function joana_op.sanear(u uuid, t timestamptz) returns void language sql as $$
  update joana_op.operacao o set concluida_em = t, motivo = 'execução interrompida', estado = case when x.ha then 'concluida' when o.passos = '{}' then 'falhou' else 'parcial' end,
    resultado = case when x.ha then o.passos || jsonb_build_object('ordem_id', o.reserva, 'aviso', 'ordem emitida; a resposta da emissão se perdeu. A situação de agora está no campo ordem') else nullif(o.passos, '{}') end
  from (select id, joana_op.ordem_existe(reserva) ha from joana_op.operacao where usuario = u and ((estado = 'executando' and iniciada_em < t - (select prazo from joana_op.config))
      or (estado in ('falhou','parcial') and ferramenta in ('ordem_emitir','pts_comentar') and iniciada_em > t - (select memoria from joana_op.config))) for update) x where o.id = x.id and (o.estado = 'executando' or x.ha) $$;
-- a fila passa a dizer a situação REAL da ordem de cada operação, lida na hora
create or replace function joana_op.fila(u uuid, p_alvos text[], p_pos bigint[], p_sinais text[] default '{}') returns jsonb language sql stable as $$
  with f as (select o.*, row_number() over (order by joana_op.semelhanca(o.sinais, p_sinais) >= (select parecida from joana_op.config) desc, o.id desc) n from joana_op.operacao o where o.usuario = u and o.alvos && p_alvos and o.estado <> 'retomada'
      and exists (select 1 from unnest(p_alvos, p_pos) a(alvo, pos) where a.alvo = any(o.alvos) and o.id > a.pos))
  select jsonb_build_object('operacoes', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('codigo', codigo, 'ferramenta', ferramenta, 'alvos', alvos, 'estado', case when estado = 'falhou' and joana_op.conferir_em(ferramenta) is not null then 'efeito não confirmado: pode ter gravado; confira antes de retomar' when estado = 'falhou' then 'interrompida ou recusada, sem efeito' else estado end, 'em', iniciada_em,
      'trecho', left(trecho, case when n <= 10 then 200 else 60 end), 'resultado', case when n <= 10 then resultado end, 'retomavel', case when estado in ('falhou','parcial') then true end, 'conferir_em', case when estado = 'falhou' then joana_op.conferir_em(ferramenta) end,
      'ordem', case when n <= 50 and ferramenta in ('ordem_emitir','pts_comentar') then joana_op.ordem_situacao(reserva) end)) order by n) filter (where n <= 50), '[]'), 'nao_mostradas', count(*) filter (where n > 50)) from f $$;
-- abrir: a resposta 'conferir' traz de uma vez tudo o que precisa ser citado. O que é segurado só cresceu num ponto: a ordem que saiu de uma nota conta como ordem da tarefa
create or replace function joana_op.abrir(u uuid, p_ferramenta text, p_alvos text[], p_sha text, p_sinais text[], p_args jsonb default null, p_trecho text default null, p_apos text[] default '{}', p_distinta_de text[] default '{}',
  p_retomar text default null, p_reserva text default null, p_agora timestamptz default null) returns jsonb language plpgsql as $$
declare t timestamptz; c joana_op.config; o joana_op.operacao; r joana_op.operacao; pos bigint[]; motivo text; par text[]; todas text[]; v text; lista jsonb; vira_ordem boolean; ult bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('joana_op:' || u::text, 0)); t := coalesce(p_agora, clock_timestamp());
  select * into c from joana_op.config; perform joana_op.sanear(u, t); p_apos := coalesce(p_apos, '{}'); p_distinta_de := coalesce(p_distinta_de, '{}');
  -- retomar pelo código: o servidor guardou o conteúdo; a Joana não precisa lembrar nem reescrever
  if p_retomar is not null then
    select * into r from joana_op.operacao where usuario = u and codigo = p_retomar; if r.id is null then return jsonb_build_object('veredito','desconhecida','executada',false); end if;
    while r.estado = 'retomada' loop select * into r from joana_op.operacao where retoma_de = r.id; end loop;
    if r.estado = 'executando' then return jsonb_build_object('veredito','em_andamento','executada',false,'codigo',r.codigo); end if;
    if r.estado = 'concluida' then return jsonb_build_object('veredito','repetida','executada',false,'codigo',r.codigo,'resultado',r.resultado,'ultima',joana_op.ultimas(u, r.alvos)); end if;
    p_ferramenta := r.ferramenta; p_alvos := r.alvos; p_sha := r.sha; p_sinais := r.sinais; p_args := r.args; p_trecho := r.trecho; p_distinta_de := p_distinta_de || r.codigo;
  end if;
  -- posição provada em cada alvo: a operação mais nova, daquele alvo e deste login, cujo código foi informado. Código inventado ou de outro login não prova nada
  select array_agg(coalesce((select max(id) from joana_op.operacao where usuario = u and codigo = any(p_apos) and a = any(alvos)), 0) order by n) into pos from unnest(p_alvos) with ordinality z(a, n);
  -- 1. há operação que o cliente não provou conhecer neste alvo: nada é gravado. Vale para qualquer texto, prazo, sessão ou destinatário
  select * into o from joana_op.operacao x where usuario = u and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id
    and exists (select 1 from unnest(p_alvos, pos) a(alvo, p) where a.alvo = any(x.alvos) and x.id > a.p) order by (sha = p_sha and ferramenta = p_ferramenta) desc, id desc limit 1;
  if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'; v := case when o.sha = p_sha and o.ferramenta = p_ferramenta then case o.estado when 'concluida' then 'repetida' when 'executando' then 'em_andamento' else 'conferir' end else 'conferir' end; end if;
  -- 2. o código foi guardado, mas o conteúdo pode ter sido esquecido: ordem anterior da mesma tarefa, ou escrita parecida, tem de ser citada pelo código
  -- todas = tudo o que precisa ser citado para esta escrita passar, inclusive o que já foi citado; par = só o que ainda falta citar. A decisão é de par; a resposta leva todas
  -- ordem é ordem, tenha saído de ordem_emitir ou de nota para agente. A última da tarefa tem de ser citada; se a resposta da emissão dela se perdeu, saber o código da operação não prova que a Joana soube da ordem: só distinta_de libera
  vira_ordem := p_ferramenta = 'ordem_emitir' or p_ferramenta = 'pts_comentar' and coalesce(p_args->>'para', '') in ('dev1-claude','desenvolvedor-2','desenvolvedor-3');
  if vira_ordem then select max(id) into ult from joana_op.operacao where usuario = u and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id and (ferramenta = 'ordem_emitir' or ferramenta = 'pts_comentar' and joana_op.ordem_existe(reserva)); end if;
  select coalesce(array_agg(codigo order by id desc), '{}'), coalesce(array_agg(codigo order by id desc) filter (where not codigo = any(p_distinta_de) and (parecida or perdida or not codigo = any(p_apos))), '{}') into todas, par from (
    select x.id, x.codigo, (iniciada_em > t - c.memoria and (sha = p_sha or sinais && p_sinais and joana_op.semelhanca(sinais, p_sinais) >= c.parecida)) parecida,
      p_ferramenta = 'ordem_emitir' and id = ult ultima_ordem, id = ult and estado = 'concluida' and not coalesce(resultado, '{}') ? 'acionamento' and not coalesce(resultado->'ordem', '{}') ? 'acionamento' and joana_op.ordem_existe(reserva) perdida
    from joana_op.operacao x where usuario = u and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id
      and (ferramenta = p_ferramenta or vira_ordem and (ferramenta = 'ordem_emitir' or ferramenta = 'pts_comentar' and joana_op.ordem_existe(reserva)))) z where parecida or ultima_ordem or perdida;
  if o.id is null and par <> '{}' then
    select * into o from joana_op.operacao where codigo = par[1];
    if o.sha = p_sha and o.estado = 'parcial' and r.id is null then r := o; o := null;   -- a mesma, que ficou pela metade: continua de onde parou
    elsif o.sha = p_sha and o.estado = 'executando' then motivo := 'em_execucao'; v := 'em_andamento'; else motivo := 'parecida_ou_ordem_anterior'; v := 'conferir'; end if;
  end if;
  if o.id is not null then
    lista := case when motivo = 'ha_operacao_que_voce_nao_informou' then joana_op.fila(u, p_alvos, pos, p_sinais) else '{"operacoes": []}' end;
    lista := lista || jsonb_build_object('operacoes', (lista->'operacoes') || coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('codigo',codigo,'ferramenta',ferramenta,'estado',estado,'em',iniciada_em,'trecho',trecho,'resultado',resultado,
        'ordem', case when ferramenta in ('ordem_emitir','pts_comentar') then joana_op.ordem_situacao(reserva) end)) order by id desc)
      from joana_op.operacao where codigo = any(todas) and not lista->'operacoes' @> jsonb_build_array(jsonb_build_object('codigo', codigo))), '[]'));
    return jsonb_build_object('veredito', v, 'executada', false, 'motivo', motivo, 'codigo', o.codigo, 'resultado', o.resultado, 'ultima', joana_op.ultimas(u, p_alvos), 'parecidas', todas) || lista
      || jsonb_build_object('como_seguir', case when v = 'em_andamento' then 'Nada foi gravado. Esta mesma escrita está em execução agora: não reenvie. Leia operacoes_feitas daqui a pouco.' else
        'Nada foi gravado. Compare você mesmo com as operações listadas; não pergunte à pessoa. Se a sua já está entre elas, está feita: não reenvie. Se ficou interrompida ou parcial, ou se a ordem dela está com acionar_pendente, chame operacao_retomar com o código dela e apos = ultima: continua a mesma, sem criar outra. Se está com efeito não confirmado, confira antes, onde conferir_em diz, se ela já existe: retomar grava de novo. Se é outra, reenvie com apos = ultima'
        || case when todas = '{}' then '.' else ' e distinta_de = parecidas, a lista inteira desta resposta.' end end);
  end if;
  -- a mesma escrita, igual, que falhou sem efeito também continua, para a fila não mostrar duas
  if r.id is null then select * into r from joana_op.operacao where usuario = u and ferramenta = p_ferramenta and alvos = p_alvos and sha = p_sha and estado = 'falhou' and iniciada_em > t - c.memoria order by id desc limit 1; end if;
  if r.id is not null then update joana_op.operacao set estado = 'retomada' where id = r.id; end if;
  insert into joana_op.operacao (codigo, usuario, ferramenta, alvos, sha, sinais, args, trecho, reserva, retoma_de, passos, iniciada_em) values (p_ferramenta || '.' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)), u, p_ferramenta, p_alvos, p_sha, p_sinais, p_args, left(p_trecho, 200),
    coalesce(r.reserva, p_reserva, 'ORD-LAB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))), r.id, coalesce(r.passos, '{}'), t) returning * into o;
  return jsonb_build_object('veredito','executar','operacao',o.id,'codigo',o.codigo,'reserva',o.reserva,'passos',o.passos,'retomada',r.id is not null) || case when p_retomar is not null then jsonb_build_object('args', o.args) else '{}' end;
end $$;
create or replace function joana_op.concluir(o bigint, res jsonb, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ declare x joana_op.operacao; begin
  
  x := joana_op.exigir(o);
  -- a ferramenta não soube da ordem, mas ela existe com o número reservado desta operação: o registro diz a verdade
  if jsonb_typeof(res) = 'object' and x.reserva is distinct from coalesce(res->>'codigo', res->>'ordem_id', res->'ordem'->>'codigo') and joana_op.ordem_existe(x.reserva) then
    res := (res - 'aviso') || jsonb_build_object('ordem', jsonb_build_object('codigo', x.reserva, 'aviso', 'ordem emitida; a resposta da emissão se perdeu. A situação de agora está no campo ordem da operação')); end if;
  update joana_op.operacao set estado = 'concluida', resultado = res, concluida_em = t where id = o; return jsonb_build_object('veredito','feita','codigo',x.codigo,'resultado',res); end $$;
create or replace function joana_op.falhar(o bigint, m text, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ declare x joana_op.operacao; begin
  x := joana_op.exigir(o); if joana_op.ordem_existe(x.reserva) then return joana_op.concluir(o, x.passos || jsonb_build_object('ordem_id', x.reserva, 'aviso', 'ordem gravada; a resposta da emissão se perdeu (' || m || '). A situação de agora está no campo ordem; não emita outra'), t); end if;
  update joana_op.operacao set estado = case when passos = '{}' then 'falhou' else 'parcial' end, motivo = m, resultado = nullif(passos,'{}'), concluida_em = t where id = o returning * into x; return jsonb_strip_nulls(jsonb_build_object('veredito', x.estado, 'codigo', x.codigo, 'motivo', m, 'conferir_em', joana_op.conferir_em(x.ferramenta))); end $$;
create or replace function joana_op.porta(op text, p jsonb) returns jsonb language plpgsql as $$ declare u uuid := (p->>'login_mcp')::uuid; x joana_op.operacao; l text[]; begin
  if op = 'abrir' then return joana_op.abrir(u, p->>'ferramenta', array(select jsonb_array_elements_text(p->'alvos')), md5((p->'args')::text), joana_op.sinais(p->>'texto'), p->'args', p->>'texto',
    array(select jsonb_array_elements_text(coalesce(p->'apos','[]'))), array(select jsonb_array_elements_text(coalesce(p->'distinta_de','[]'))), p->>'retomar', p->>'reserva'); end if;
  if op = 'ordem' then return (select joana_op.ordem_situacao(reserva) from joana_op.operacao where usuario = u and codigo = p->>'codigo'); end if;   -- só leitura, só do próprio login
  if op = 'ler' then l := array(select jsonb_array_elements_text(coalesce(p->'alvos','[]'))); return joana_op.ler(u, nullif(l, '{}')); end if;
  select * into x from joana_op.operacao where id = (p->>'operacao')::bigint and usuario = u for update; if x.id is null then raise exception 'operação desconhecida'; end if;
  if op = 'pts' and x.estado <> 'concluida' then return joana_op.executar(x, p->>'acao', p->'p', p->>'passo'); end if;
  if x.estado = 'concluida' then return jsonb_build_object('veredito','feita','codigo',x.codigo,'resultado',x.resultado); end if;
  if op = 'concluir' then return joana_op.concluir(x.id, p->'resultado'); elsif op = 'falhar' then return joana_op.falhar(x.id, left(p->>'motivo', 300)); end if; raise exception 'op desconhecida'; end $$;
commit;
