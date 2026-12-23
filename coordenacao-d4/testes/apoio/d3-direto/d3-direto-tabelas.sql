-- Canal direto D3 → Central (Ed25519) · DELTA SQL só com objetos NOVOS (parecer D3 7f923a5, P-3 ponto 4). Não altera função, tabela
-- nem gatilho existente. O SQL garante só ESTRUTURA (sequência, encadeamento, unicidade, append-only, projeto, no máximo 1 ativa).
-- A criptografia (passkey do documento e Ed25519 do pedido) é conferida na Edge, na rotina do D3 (passo 0) e no verificador offline:
-- quem administra o banco consegue chamar estas funções ou inserir direto — isso NÃO é controle e não é apresentado como tal.
-- Interruptor nasce DESLIGADO. Troque __PROJETO__ pelo ref do projeto Supabase (20 caracteres) antes de aplicar.
begin;
do $$ begin
  if to_regclass('pts_hml.d3_documentos') is not null then raise exception 'PARAR: já instalado'; end if;
  if '__PROJETO__' !~ '^[a-z0-9]{20}$' then raise exception 'PARAR: informe o ref do projeto'; end if;
end $$;
insert into pts_hml.config (chave, valor) values ('d3_direto', jsonb_build_object('ativo', false, 'so_ed25519', false, 'projeto', '__PROJETO__', 'emissor', 'd3-hml'));

-- documentos D3-CHAVE/1 (histórico das chaves; RA-5, RA-8): literal recebido + campos extraídos para as travas de estrutura
create table pts_hml.d3_documentos (
  emissor text not null, seq int not null check (seq >= 1), acao text not null check (acao in ('registrar','revogar')),
  chave_id text not null, impressao_sha256 text not null check (impressao_sha256 ~ '^[0-9a-f]{64}$'), publica_spki_b64url text not null,
  anterior text check (anterior ~ '^[0-9a-f]{64}$'), hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  registros_n int not null check (registros_n >= 0), registros_hash text not null check (registros_hash ~ '^[0-9a-f]{64}$'),   -- D3-2
  documento text not null, documento_sha256 text not null, aplicado_em timestamptz not null default now(),
  primary key (emissor, seq), unique (hash), check ((seq = 1) = (anterior is null)));
create unique index d3_documentos_chave_id_unica on pts_hml.d3_documentos (emissor, chave_id) where acao = 'registrar';
create unique index d3_documentos_impressao_unica on pts_hml.d3_documentos (impressao_sha256) where acao = 'registrar';
create unique index d3_documentos_uma_revogacao on pts_hml.d3_documentos (emissor, chave_id) where acao = 'revogar';
-- nonces dos pedidos (RA-10); guardados por mais tempo que a janela de 5 min
create table pts_hml.d3_nonces (emissor text not null, nonce text not null, criado_em timestamptz not null default now(), primary key (emissor, nonce));
-- registros dos pedidos do D3 com assinatura válida (RA-11): cadeia n/anterior/hash, bytes do corpo e mensagem canônica
create table pts_hml.d3_registros (
  emissor text not null, n int not null check (n >= 1), anterior text not null check (anterior ~ '^[0-9a-f]{64}$'), hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  chave_id text not null, mensagem text not null, assinatura text not null, corpo bytea not null, rota text not null, ordem text not null,
  resultado int not null, detalhe text, gravado_em timestamptz not null default now(),
  op text not null default '-' check (op in ('-','fase','evento','recusa')), sessao text not null default '' check (sessao ~ '^([0-9a-f]{32})?$'),   -- limites RA-12 (C-1, C-2)
  -- D3-3: a cadeia é POR CHAVE. A chave nova ramifica do limite da revogação (n = registros_n + 1); o que a chave revogada gravou
  -- acima do limite continua aqui (append-only) e é só CLASSIFICADO como quarentena — nunca apagado nem alterado.
  primary key (emissor, chave_id, n), unique (hash), unique (emissor, chave_id, anterior));
revoke all on pts_hml.d3_documentos, pts_hml.d3_nonces, pts_hml.d3_registros from public, anon, authenticated;

create function pts_hml._d3_so_acrescimo() returns trigger language plpgsql as $f$
begin raise exception '%: só acréscimo (append-only)', tg_table_name; end $f$;
revoke all on function pts_hml._d3_so_acrescimo() from public, anon, authenticated;
create trigger so_acrescimo before update or delete on pts_hml.d3_documentos for each row execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo_t before truncate on pts_hml.d3_documentos for each statement execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo before update or delete on pts_hml.d3_registros for each row execute function pts_hml._d3_so_acrescimo();
create trigger so_acrescimo_t before truncate on pts_hml.d3_registros for each statement execute function pts_hml._d3_so_acrescimo();

-- chave ativa = último "registrar" ainda não revogado (derivada do histórico; não há tabela à parte para divergir)
create function pts_hml.d3_chave_ativa(p_emissor text) returns pts_hml.d3_documentos language sql stable set search_path to 'pts_hml','pg_temp' as $f$
  select d.* from pts_hml.d3_documentos d where d.emissor = p_emissor and d.acao = 'registrar'
     and not exists (select 1 from pts_hml.d3_documentos r where r.emissor = d.emissor and r.acao = 'revogar' and r.chave_id = d.chave_id)
   order by d.seq desc limit 1 $f$;

-- Aplica UM LOTE de documentos já conferidos pela Edge (1 = registrar ou revogar; 2 = troca atômica revogar + registrar).
-- p_lote = [{ "documento": "<texto literal>", "hash": "<hash canônico com autorizacao>" }, …]. Tudo ou nada.
create function pts_hml.d3_documentos_aplicar(p_lote jsonb) returns jsonb language plpgsql security definer set search_path to 'pts_hml','pg_temp' as $f$
declare c jsonb; it jsonb; d jsonb; ult pts_hml.d3_documentos; at pts_hml.d3_documentos; em text; n int := 0; rn int; rh text; h_em_n text; ur pts_hml.d3_documentos;
begin
  perform 1 from pts_hml.config where chave = 'd3_direto' for update;      -- serializa registros e trocas
  c := pts_hml.cfg('d3_direto'); em := c->>'emissor';
  if c is null then return jsonb_build_object('status', 503, 'erro', 'canal direto não instalado'); end if;
  if jsonb_typeof(p_lote) <> 'array' or jsonb_array_length(p_lote) not between 1 and 2 then return jsonb_build_object('status', 422, 'erro', 'lote de 1 ou 2 documentos'); end if;
  for it in select * from jsonb_array_elements(p_lote) loop
    begin d := (it->>'documento')::jsonb; exception when others then raise exception 'D3DOC:422:documento ilegível'; end;
    if coalesce(it->>'hash','') !~ '^[0-9a-f]{64}$' then raise exception 'D3DOC:422:hash do documento'; end if;
    if d->>'versao' is distinct from 'D3-CHAVE/1' then raise exception 'D3DOC:422:versão'; end if;
    if d->>'emissor' is distinct from em then raise exception 'D3DOC:422:emissor'; end if;
    if d->>'projeto' is distinct from c->>'projeto' then raise exception 'D3DOC:422:projeto de outro ambiente'; end if;
    if now() > (d->>'aplicar_ate')::timestamptz or now() < (d->>'emitido_em')::timestamptz - interval '5 minutes'
       or (d->>'aplicar_ate')::timestamptz - (d->>'emitido_em')::timestamptz > interval '24 hours' then raise exception 'D3DOC:422:fora da janela de aplicação'; end if;
    select * into ult from pts_hml.d3_documentos where emissor = em order by seq desc limit 1;
    if (d->>'seq')::int is distinct from coalesce(ult.seq, 0) + 1 then raise exception 'D3DOC:409:seq repetido ou pulado'; end if;
    if (d->>'anterior') is distinct from ult.hash then raise exception 'D3DOC:409:anterior não confere'; end if;
    -- D3-2 (estrutura): registros_n/registros_hash ligam o documento à cadeia de registros. Vêm da cabeça TESTEMUNHADA pela rotina.
    begin rn := (d->>'registros_n')::int; exception when others then raise exception 'D3DOC:422:registros_n'; end;
    rh := d->>'registros_hash';
    if rn is null or rn < 0 or coalesce(rh,'') !~ '^[0-9a-f]{64}$' or ((rn = 0) <> (rh = repeat('0', 64))) then raise exception 'D3DOC:422:registros_n ou registros_hash'; end if;
    at := pts_hml.d3_chave_ativa(em);
    if d->>'acao' = 'registrar' then
      if at.seq is not null then raise exception 'D3DOC:409:já existe chave ativa (revogue antes)'; end if;
      if exists (select 1 from pts_hml.d3_documentos where acao = 'registrar' and (impressao_sha256 = d->>'impressao_sha256' or (emissor = em and chave_id = d->>'chave_id'))) then
        raise exception 'D3DOC:409:chave_id ou impressão já usados'; end if;
      -- a chave nova começa exatamente onde a anterior foi revogada (0 no primeiro documento)
      select * into ur from pts_hml.d3_documentos where emissor = em and acao = 'revogar' order by seq desc limit 1;
      if rn is distinct from coalesce(ur.registros_n, 0) or rh is distinct from coalesce(ur.registros_hash, repeat('0', 64)) then
        raise exception 'D3DOC:409:registros_n/registros_hash diferentes da cabeça em que a chave anterior foi revogada'; end if;
    elsif d->>'acao' = 'revogar' then
      if at.seq is null or at.chave_id <> d->>'chave_id' or at.impressao_sha256 <> d->>'impressao_sha256' or at.publica_spki_b64url <> d->>'publica_spki_b64url' then
        raise exception 'D3DOC:409:revogação não corresponde à chave ativa'; end if;
      if rn < at.registros_n then raise exception 'D3DOC:409:revogação antes do início da chave'; end if;
      -- D3-3: o limite tem de estar na cadeia DA CHAVE que está sendo revogada (ou ser o ponto em que ela começou).
      -- Se a cabeça testemunhada não aparece mais aqui, a recusa já é prova de reescrita (RC-5/RC-6): decisão do titular.
      if rn = at.registros_n then
        if rh is distinct from at.registros_hash then raise exception 'D3DOC:409:registros_hash não confere com o início da chave'; end if;
      else
        select r.hash into h_em_n from pts_hml.d3_registros r where r.emissor = em and r.chave_id = at.chave_id and r.n = rn;
        if h_em_n is null then raise exception 'D3DOC:409:registros_n além da cabeça da cadeia da chave'; end if;
        if h_em_n is distinct from rh then raise exception 'D3DOC:409:registros_hash não confere com o registro registros_n'; end if;
      end if;
    else raise exception 'D3DOC:422:ação'; end if;
    insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, anterior, hash, registros_n, registros_hash, documento, documento_sha256)
      values (em, (d->>'seq')::int, d->>'acao', d->>'chave_id', d->>'impressao_sha256', d->>'publica_spki_b64url', d->>'anterior', it->>'hash', rn, rh, it->>'documento',
              encode(sha256(convert_to(it->>'documento', 'UTF8')), 'hex'));
    n := n + 1;
  end loop;
  -- a troca (2 documentos) tem de terminar com chave ativa: revogar + registrar; nunca registrar + revogar
  if jsonb_array_length(p_lote) = 2 and (pts_hml.d3_chave_ativa(em)).seq is null then raise exception 'D3DOC:422:troca tem de ser revogar + registrar'; end if;
  return jsonb_build_object('status', 201, 'aplicados', n, 'ativa', (pts_hml.d3_chave_ativa(em)).impressao_sha256);
exception when others then
  if sqlerrm like 'D3DOC:%' then return jsonb_build_object('status', split_part(sqlerrm, ':', 2)::int, 'erro', split_part(sqlerrm, ':', 3)); end if;
  raise;
end $f$;

-- Grava UM pedido do D3 cuja assinatura a Edge já conferiu: nonce único, n = cabeça + 1, anterior = hash da cabeça. Estrutura só.
-- D3-3: a cabeça é o último registro DA CHAVE ATIVA ou, se ela ainda não gravou, (registros_n, registros_hash) do documento dela.
create function pts_hml.d3_registro_gravar(p jsonb) returns jsonb language plpgsql security definer set search_path to 'pts_hml','pg_temp' as $f$
declare c jsonb; em text; ult pts_hml.d3_registros; at pts_hml.d3_documentos; cn int; ch text;
begin
  perform 1 from pts_hml.config where chave = 'd3_direto' for update;
  c := pts_hml.cfg('d3_direto'); em := c->>'emissor';
  if c is null or coalesce((c->>'ativo')::boolean, false) is not true then return jsonb_build_object('status', 503, 'erro', 'canal direto desligado'); end if;
  at := pts_hml.d3_chave_ativa(em);
  if at.seq is null or at.chave_id is distinct from p->>'chave_id' then return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  if abs(extract(epoch from now() - (p->>'criado_em')::timestamptz)) > 300 then return jsonb_build_object('status', 401, 'erro', 'não autorizado'); end if;
  select * into ult from pts_hml.d3_registros where emissor = em and chave_id = at.chave_id order by n desc limit 1;
  cn := coalesce(ult.n, at.registros_n); ch := coalesce(ult.hash, at.registros_hash);
  if (p->>'n')::int is distinct from cn + 1 or (p->>'anterior') is distinct from ch then
    return jsonb_build_object('status', 409, 'erro', 'cadeia: n ou anterior não conferem', 'cabeca', jsonb_build_object('n', cn, 'hash', ch)); end if;
  begin insert into pts_hml.d3_nonces (emissor, nonce) values (em, p->>'nonce');
  exception when unique_violation then return jsonb_build_object('status', 409, 'erro', 'pedido repetido (nonce)'); end;
  insert into pts_hml.d3_registros (emissor, n, anterior, hash, chave_id, mensagem, assinatura, corpo, rota, ordem, resultado, detalhe, op, sessao)
    values (em, (p->>'n')::int, p->>'anterior', p->>'hash', p->>'chave_id', p->>'mensagem', p->>'assinatura', decode(p->>'corpo_hex', 'hex'), p->>'rota', p->>'ordem',
            (p->>'resultado')::int, left(p->>'detalhe', 300), coalesce(p->>'op', '-'), coalesce(p->>'sessao', ''));
  return jsonb_build_object('status', 201, 'n', (p->>'n')::int, 'hash', p->>'hash');
end $f$;

-- D3-3 · classificação DERIVADA (sem UPDATE, sem DELETE): situação de cada registro pela estrutura dos documentos.
--   'valido'     = dentro do intervalo da chave (de = registros_n do registrar + 1; ate = registros_n do revogar, se houver)
--   'quarentena' = chave revogada e n acima do limite da revogação
--   'fora'       = antes do início da chave (não deveria existir; o verificador reprova)
create view pts_hml.d3_registros_situacao as
  select r.emissor, r.n, r.chave_id, r.hash, r.anterior, r.rota, r.ordem, r.resultado, r.gravado_em, r.op, r.sessao,
         case when r.n <= g.registros_n then 'fora' when v.seq is not null and r.n > v.registros_n then 'quarentena' else 'valido' end as situacao
    from pts_hml.d3_registros r
    join pts_hml.d3_documentos g on g.emissor = r.emissor and g.chave_id = r.chave_id and g.acao = 'registrar'
    left join pts_hml.d3_documentos v on v.emissor = r.emissor and v.chave_id = r.chave_id and v.acao = 'revogar';
-- Efeitos a tratar no RC-7: ordem, rota e resultado de cada registro em quarentena.
create view pts_hml.d3_efeitos_quarentena as
  select s.emissor, s.n, s.chave_id, s.ordem, s.rota, s.resultado, s.hash, s.gravado_em from pts_hml.d3_registros_situacao s where s.situacao = 'quarentena';
-- C4-1: o parecer estruturado só vale se o registro que o trouxe (pelo hash) estiver na cadeia válida. Quarentena, 'fora' ou hash desconhecido = false.
create function pts_hml.d3_registro_vale(p_hash text) returns boolean language sql stable security definer set search_path to 'pts_hml','pg_temp' as $f$
  select coalesce((select s.situacao = 'valido' from pts_hml.d3_registros_situacao s where s.hash = p_hash and s.emissor = pts_hml.cfg('d3_direto')->>'emissor'), false) $f$;
-- Cabeça da cadeia VÁLIDA: último registro da chave ativa; sem registro dela, o ponto do documento que a registrou;
-- sem chave ativa, o limite da última revogação; sem nada, (0, zeros).
create function pts_hml.d3_cabeca_valida(p_emissor text) returns jsonb language sql stable security definer set search_path to 'pts_hml','pg_temp' as $f$
  with at as (select * from pts_hml.d3_chave_ativa(p_emissor)),
       ur as (select d.registros_n, d.registros_hash from pts_hml.d3_documentos d where d.emissor = p_emissor and d.acao = 'revogar' order by d.seq desc limit 1)
  select coalesce(
    (select jsonb_build_object('n', r.n, 'hash', r.hash) from pts_hml.d3_registros r, at where at.seq is not null and r.emissor = p_emissor and r.chave_id = at.chave_id order by r.n desc limit 1),
    (select jsonb_build_object('n', at.registros_n, 'hash', at.registros_hash) from at where at.seq is not null),
    (select jsonb_build_object('n', ur.registros_n, 'hash', ur.registros_hash) from ur),
    jsonb_build_object('n', 0, 'hash', repeat('0', 64))) $f$;
-- Leitura mínima para a rotina do D3 (passo 0) e para o verificador offline: documentos literais, cabeça da cadeia VÁLIDA,
-- contagem da quarentena e interruptor. É informação da Central: o passo 0 confere tudo de novo, não confia nela.
create function pts_hml.d3_publico() returns jsonb language sql stable security definer set search_path to 'pts_hml','pg_temp' as $f$
  select jsonb_build_object(
    'projeto', pts_hml.cfg('d3_direto')->>'projeto', 'ativo', coalesce((pts_hml.cfg('d3_direto')->>'ativo')::boolean, false), 'so_ed25519', coalesce((pts_hml.cfg('d3_direto')->>'so_ed25519')::boolean, false),
    'documentos', coalesce((select jsonb_agg(jsonb_build_object('seq', d.seq, 'documento', d.documento, 'hash', d.hash) order by d.seq) from pts_hml.d3_documentos d where d.emissor = pts_hml.cfg('d3_direto')->>'emissor'), '[]'::jsonb),
    'cabeca', pts_hml.d3_cabeca_valida(pts_hml.cfg('d3_direto')->>'emissor'),
    'registros', (select count(*) from pts_hml.d3_registros r where r.emissor = pts_hml.cfg('d3_direto')->>'emissor'),
    'quarentena', (select count(*) from pts_hml.d3_efeitos_quarentena e where e.emissor = pts_hml.cfg('d3_direto')->>'emissor')) $f$;
-- Exporta TUDO o que há entre dois n (válidos e quarentena, sem filtro: a classificação é de quem verifica). Até 500 por chamada.
create function pts_hml.d3_registros_exportar(p_de int, p_ate int) returns jsonb language sql stable security definer set search_path to 'pts_hml','pg_temp' as $f$
  select coalesce(jsonb_agg(x.j order by x.n, x.gravado_em, x.chave_id), '[]'::jsonb) from (
    select r.n, r.gravado_em, r.chave_id, jsonb_build_object('n', r.n, 'chave_id', r.chave_id, 'mensagem', r.mensagem, 'assinatura', r.assinatura,
             'corpo_b64', translate(rtrim(encode(r.corpo, 'base64'), '='), E'+/\n', '-_'), 'hash', r.hash, 'resultado', r.resultado) as j
      from pts_hml.d3_registros r where r.emissor = pts_hml.cfg('d3_direto')->>'emissor' and r.n between p_de and p_ate
     order by r.n, r.gravado_em, r.chave_id limit 500) x $f$;
create function pts_hml.d3_nonces_limpar() returns int language sql security definer set search_path to 'pts_hml','pg_temp' as $f$
  with x as (delete from pts_hml.d3_nonces where criado_em < now() - interval '24 hours' returning 1) select count(*)::int from x $f$;
revoke all on function pts_hml.d3_documentos_aplicar(jsonb), pts_hml.d3_registro_gravar(jsonb), pts_hml.d3_publico(), pts_hml.d3_registros_exportar(int,int), pts_hml.d3_nonces_limpar(), pts_hml.d3_chave_ativa(text), pts_hml.d3_registro_vale(text), pts_hml.d3_cabeca_valida(text) from public, anon, authenticated;
revoke all on pts_hml.d3_registros_situacao, pts_hml.d3_efeitos_quarentena from public, anon, authenticated;
commit;
select pts_hml.cfg('d3_direto') as config, pts_hml.d3_publico() as publico;
