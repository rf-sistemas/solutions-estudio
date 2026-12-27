#!/usr/bin/env python3
"""Gera c8_nativos.sql, a volta, a conferência e os roteiros de ligar e desligar. Os corpos de antes saem de ../../rodada-nova/sql/funcoes.parte.sql (cb90884).
c8_vigente e c8_rodada são os de cb90884 com os trechos de MUDA, cada um achado exatamente uma vez; c8_nativos_passo e c8_nativos_vez vêm de *.parte.sql."""
import hashlib, pathlib, re, sys
D = pathlib.Path(__file__).resolve().parent; C8 = D.parent.parent
base = (C8 / "rodada-nova/sql/funcoes.parte.sql").read_text()
def funcao(t, nome):
    i = re.search(r"create (?:or replace )?function pts_hml\." + nome + r"\(", t).start(); return t[i:re.compile(r"\$\$;").search(t, i).end()] + "\n"
def md5(f): return hashlib.md5(re.search(r"as \$\$(.*)\$\$;", f, re.S)[1].encode()).hexdigest()
def troca(f): return f.replace("create function", "create or replace function", 1)
antes = {k: troca(funcao(base, k)) for k in ("c8_vigente", "c8_rodada", "c8_nativos_passo")}
MUDA = {"c8_vigente": [
    # repositório e hora da entrega que vale saem no resultado, para o caminho geral filtrar
    ("ult bigint; fato_em timestamptz;", "ult bigint; fato_em timestamptz; fem timestamptz;"),
    ("ult := x.id; fato_em := fa.em;", "ult := x.id; fato_em := fa.em; fem := fx.em;"),
    ("ult := r.oid; fato_em := r.em;\n    if exists", "ult := r.oid; fato_em := r.em; fem := r.em;\n    if exists"),
    ("'commit', ee[3]);", "'commit', ee[3], 'repo', ee[1], 'entregue_em', fem);"),
    # veto tardio: vale a hora em que o titular ESCREVEU (cadeia de eventos do pedido, hora do servidor), e não a da leitura. Sem o evento, vale a da leitura, como antes
    ("  -- Veto posterior ao parecer não derruba, como na entrega original\n", "  -- Veto posterior ao parecer não derruba, como na entrega original. A hora do veto é a da ESCRITA pelo titular; lido tarde, conta do mesmo jeito\n"),
    ("or i.suspensa_em <= fato_em or (", "or least(i.suspensa_em, (select least(y.origem_em, y.em) from estudio_joana.eventos y where y.protocolo = i.protocolo and y.seq = i.suspensa_msg)) <= fato_em or ("),
    ("from joana_memoria.intencao_leituras l where l.protocolo = i.protocolo and l.seq > i.autorizada_seq and l.efeito <> 'nenhum' and l.em <= fato_em)",
     "from joana_memoria.intencao_leituras l left join estudio_joana.eventos y on y.protocolo = l.protocolo and y.seq = l.seq\n         where l.protocolo = i.protocolo and l.seq > i.autorizada_seq and l.efeito <> 'nenhum' and least(y.origem_em, y.em, l.em) <= fato_em)")],
  "c8_rodada": [("'simulacao', true, 'gravaria', txt)", "'simulacao', true, 'gravaria', txt, 'repo', g->'repo', 'entregue_em', g->'entregue_em')")]}
def muda(k):
    f = antes[k]
    for x, y in MUDA[k]: assert f.count(x) == 1, (k, f.count(x), x); f = f.replace(x, y)
    return f
passo = (D / "passo.parte.sql").read_text(); vez = (D / "vez.parte.sql").read_text()
novo = ("-- ---------- c8_vigente: a mesma de cb90884, com a hora autêntica do veto e mais dois campos no resultado ----------\n" + muda("c8_vigente")
  + "\n-- ---------- c8_rodada: a mesma de cb90884; a simulação passa a dizer o repositório e a hora da entrega ----------\n" + muda("c8_rodada") + "\n" + vez + "\n" + passo)
P = "pts_hml, extensions, pg_temp"; S = "plpgsql s invoker search_path=" + P; V = "plpgsql v invoker search_path=" + P
TROCA = [("pts_hml.c8_vigente(text)", "c8_vigente", S, "jsonb"), ("pts_hml.c8_rodada(text,boolean)", "c8_rodada", V, "jsonb"), ("pts_hml.c8_nativos_passo()", "c8_nativos_passo", V, "jsonb")]
NOVAS = [("pts_hml.c8_nativos_vez(text)", "c8_nativos_vez", S, "jsonb")]
FOCAL = (C8 / "fechamento/sql/focal.parte.sql").read_text(); parecer = md5(funcao(FOCAL, "c8_parecer"))
# as que chamam ou são chamadas: conferidas e nunca tocadas. motor_ciclo: corpo do HML e corpo do contrato, com comentários
VIZ = [("pts_hml.c8_dispensa(text)", [md5(funcao(base, "c8_dispensa"))], S, "boolean", True), ("pts_hml.c8_foco(text)", [md5(funcao(base, "c8_foco"))], "plpgsql s invoker search_path=pg_catalog, pg_temp", "jsonb", True),
       ("pts_hml.c8_conciliar(text,boolean,boolean)", ["0ea2ed707c41b45f7820eed1274b33ab"], V, "jsonb", True), ("pts_hml.c8_parecer(text,jsonb)", [parecer], S, "jsonb", True),
       ("pts_hml.motor_ciclo()", ["2501373d63decd32b752cf719332655c", "b9cc11492cfa70ece9462b69ff51b148"], "plpgsql v definer search_path=pts_hml, extensions, pg_catalog", "jsonb", False),
       ("pts_hml.vigia_sem_resposta()", ["42b89d67ae2be313435dc3beceb11279"], "plpgsql v definer search_path=pts_hml, pg_temp", "jsonb", False)]
ANTES = [(n, [md5(antes[k])], a, r, True) for n, k, a, r in TROCA] + VIZ
DEPOIS = [(n, [md5(funcao(novo, k))], a, r, True) for n, k, a, r in TROCA + NOVAS] + VIZ
CERTO = """md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))"""
LIDO = "concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão'))"
def de(fs): return "(values\n" + ",\n".join(f"    ('{n}', array[{', '.join(map(repr, m))}], '{a}', '{r}', {str(c).lower()})" for n, m, a, r, c in fs) + """) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang"""
def trava(fs, msg): return f"""  select string_agg(f.nome || ' (lido: ' || {LIDO} || ')', '; ') into q from {de(fs)}
   where ({CERTO}) is not true;
  if q is not null then raise exception 'C-8 nativos: {msg}: %. Nada mudou', q; end if;
"""
CHAVES = "'c8_focal', 'c8_estados_central', 'c8_nativos'"
CHAVE = f"  if exists (select 1 from pts_hml.config where chave in ({CHAVES})) then raise exception 'C-8 nativos: há chave do C-8 ligada. Nada mudou: rodar com as chaves ausentes'; end if;\n"
AGENDA = "  if exists (select 1 from cron.job where command ~ 'c8_nativos_passo') then raise exception 'C-8 nativos: o passo geral está agendado. Nada mudou: retirar a agenda antes'; end if;\n"
SOBRA = "  select string_agg(p.oid::regprocedure::text, ', ') into q from pg_proc p where p.pronamespace = 'pts_hml'::regnamespace and p.proname = 'c8_nativos_vez';\n  if q is not null then raise exception 'C-8 nativos: já existe %. Nada mudou', q; end if;\n"
# a hora da escrita mora em estudio_joana.eventos: as quatro colunas têm de existir e ser legíveis por quem instala, sem RLS no caminho
LEGIVEL = """coalesce((select count(*) = 4 from pg_attribute a where a.attrelid = to_regclass('estudio_joana.eventos') and not a.attisdropped and (a.attname::text, a.atttypid::regtype::text) in (('protocolo', 'text'), ('seq', 'bigint'), ('origem_em', 'timestamp with time zone'), ('em', 'timestamp with time zone')))
     and has_table_privilege(to_regclass('estudio_joana.eventos'), 'select') and not row_security_active(to_regclass('estudio_joana.eventos')), false)"""
EVENTOS = f"  if not {LEGIVEL} then raise exception 'C-8 nativos: estudio_joana.eventos não tem as colunas esperadas ou não é legível. Nada mudou'; end if;\n"
GUARDA = "  perform set_config('c8.dispensadas', coalesce((select string_agg(id, ', ' order by id) from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id)), ''), true);\n"
PERDEU = """  select string_agg(i, ', ') into q from unnest(string_to_array(current_setting('c8.dispensadas'), ', ')) i where not pts_hml.c8_dispensa(i);
  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 nativos: a troca derrubaria a dispensa de %, e o vigia acionaria o revisor. Nada mudou', q; end if;
"""
SOLTAR = "-- Se alguma tarefa hoje dispensada perder a dispensa, recusa e diz qual: o vigia acionaria o revisor em até 5 min.\n-- Para seguir assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';\n"
ida = f"""-- C-8 · nativos: filtros repos/desde na nota da rodada nova, erro isolado por tarefa e hora autêntica do veto tardio (achados do D3, ORD-20261227-0JJB9LPR, nota PTS 31)
-- ORD-20261227-6YTDFJDP · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 rodada nova de cb90884. Gerado por montar.py: não editar à mão.
-- Troca 3 corpos (c8_vigente, c8_rodada, c8_nativos_passo) e cria 1 função fechada (c8_nativos_vez). Não toca outra função, tarefa, caixa, chave, agenda, tabela nem gatilho. Tudo ou nada.
{SOLTAR}begin;
do $c8$ declare q text; begin
{CHAVE}{AGENDA}{SOBRA}{EVENTOS}{trava(ANTES, 'corpo, atributo, dono ou permissão não é o conferido')}{GUARDA}end $c8$;

{novo}
do $c8$ declare q text; begin
{trava(DEPOIS, 'o resultado não é o esperado')}{PERDEU}end $c8$;
commit;
"""
volta = f"""-- Volta de c8_nativos.sql: devolve letra por letra os 3 corpos de cb90884 e retira c8_nativos_vez. Rodar ANTES das outras voltas do C-8, com o caminho geral desligado (desligar_c8_nativos.sql).
-- Gerado por montar.py: não editar à mão. O que já foi gravado na cadeia fica.
{SOLTAR}begin;
do $c8$ declare q text; begin
{CHAVE}{AGENDA}{trava(DEPOIS, 'o que está instalado não é este delta')}{GUARDA}end $c8$;
{antes['c8_vigente']}{antes['c8_rodada']}{antes['c8_nativos_passo']}drop function pts_hml.c8_nativos_vez(text);
do $c8$ declare q text; begin
{trava(ANTES, 'a volta não devolveu o de antes')}{PERDEU}end $c8$;
commit;
"""
def linhas(rot, fs): return f"select '{rot} ' || f.nome as item, ({CERTO}) is true as ok, {LIDO} as lido\n  from {de(fs)}"
conferir = f"""-- Conferência SÓ LEITURA. Gerado por montar.py: não editar à mão. Rodar com o mesmo usuário que vai instalar.
-- ANTES de instalar: linhas "antes:", "ausente:", "chave:", "agenda:" e "eventos:" todas true. DEPOIS: "depois:", "chave:", "agenda:" e "eventos:" todas true. Qualquer outra coisa: parar e trazer a coluna lido.
-- As linhas "dispensada:" só informam as tarefas dispensadas hoje: têm de ser as mesmas antes e depois.
{linhas('antes:', ANTES)} union all
{linhas('depois:', DEPOIS)} union all
select 'ausente: ' || k, to_regprocedure(k) is null, coalesce(to_regprocedure(k)::text, 'ausente') from unnest(array['pts_hml.c8_nativos_vez(text)']) k union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array[{CHAVES}, 'c8_curso_min']) k union all
select 'agenda: passo geral fora do cron', not exists (select 1 from cron.job where command ~ 'c8_nativos_passo'), (select count(*)::text from cron.job where command ~ 'c8_nativos_passo') union all
select 'eventos: colunas e leitura', {LEGIVEL}, coalesce(to_regclass('estudio_joana.eventos')::text, 'ausente') union all
select 'dispensada: ' || t.id, true, t.estado from pts_hml.tarefas t where t.estado = 'executada' and pts_hml.c8_dispensa(t.id)
order by 1;
"""
ligar = f"""-- LIGA o caminho geral: a partir daqui o banco GRAVA SOZINHO, uma tarefa por minuto. SÓ com parecer do D3 e autorização específica do Renato. Gerado por montar.py: não editar à mão.
-- Só entram entregas concluídas DEPOIS desta hora, do repositório abaixo. Recusa com chave do C-8 já presente, com o passo já agendado ou se o instalado não for exatamente c8_nativos.sql. Tudo ou nada.
begin;
do $c8$ declare q text; begin
{CHAVE}{AGENDA}{EVENTOS}{trava(DEPOIS, 'o que está instalado não é este delta')}  insert into pts_hml.config (chave, valor) values ('c8_nativos', jsonb_build_object('ligado', true, 'repos', jsonb_build_array('rf-sistemas/solutions-estudio'), 'desde', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  perform cron.schedule('pts-hml-c8-nativos', '* * * * *', 'select pts_hml.c8_nativos_passo()');
end $c8$;
commit;
select valor as c8_nativos, (select count(*) from cron.job where command ~ 'c8_nativos_passo') as agendas from pts_hml.config where chave = 'c8_nativos';
"""
desligar = """-- DESLIGA o caminho geral: retira a agenda e a chave. Pode ser repetido. O que já foi gravado fica na cadeia; nenhuma tarefa, dispensa ou função muda. Gerado por montar.py: não editar à mão.
begin;
select cron.unschedule(jobid) from cron.job where command ~ 'c8_nativos_passo';
delete from pts_hml.config where chave = 'c8_nativos';
commit;
select (select count(*) from cron.job where command ~ 'c8_nativos_passo') as agendas, (select count(*) from pts_hml.config where chave = 'c8_nativos') as chaves, pts_hml.c8_nativos_passo()->>'status' as passo;   -- esperado: 0, 0, 409
"""
saida = {"c8_nativos.sql": ida, "c8_nativos_volta.sql": volta, "conferir_nativos.sql": conferir, "ligar_c8_nativos.sql": ligar, "desligar_c8_nativos.sql": desligar}
if "--conferir" in sys.argv: sys.exit(0 if all((D / n).read_text() == t for n, t in saida.items()) else 1)
for n, t in saida.items(): (D / n).write_text(t)
for n, m, *_ in DEPOIS[:4]: print(n, m[0])
