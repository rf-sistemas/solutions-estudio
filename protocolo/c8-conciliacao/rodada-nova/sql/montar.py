#!/usr/bin/env python3
"""Gera c8_rodada_nova.sql, a volta e a conferência. Os corpos de antes saem de ../../rodadas/sql (58fa2e0) e ../../fechamento/sql (8f54d986)."""
import hashlib, pathlib, re, sys
D = pathlib.Path(__file__).resolve().parent; C8 = D.parent.parent
novo = (D / "funcoes.parte.sql").read_text()
def funcao(t, nome):
    i = re.search(r"create (?:or replace )?function pts_hml\." + nome + r"\(", t).start(); return t[i:re.compile(r"\$\$;").search(t, i).end()] + "\n"
def md5(f): return hashlib.md5(re.search(r"as \$\$(.*)\$\$;", f, re.S)[1].encode()).hexdigest()
antes = {"c8_dispensa": funcao((C8 / "rodadas/sql/dispensa.parte.sql").read_text(), "c8_dispensa"),
         "c8_foco": funcao((C8 / "fechamento/sql/focal.parte.sql").read_text(), "c8_foco").replace("create function", "create or replace function", 1)}
assert md5(antes["c8_dispensa"]) == "b6817eb253d0623a64fb93132049c024"
P = "pts_hml, extensions, pg_temp"; S = "plpgsql s invoker search_path=" + P; V = "plpgsql v invoker search_path=" + P; F = "sql s invoker search_path=pg_catalog, pg_temp"
TROCA = [("pts_hml.c8_dispensa(text)", "c8_dispensa", S, "boolean"), ("pts_hml.c8_foco(text)", "c8_foco", F, "jsonb")]
ATR_NOVO = {"c8_foco": "plpgsql s invoker search_path=pg_catalog, pg_temp"}   # c8_foco passa de sql a plpgsql: só toca a nativa com c8_nativos ligada
NOVAS = [("pts_hml.c8_vigente(text)", "c8_vigente", S, "jsonb"), ("pts_hml.c8_rodada(text,boolean)", "c8_rodada", V, "jsonb"), ("pts_hml.c8_nativos_passo()", "c8_nativos_passo", V, "jsonb")]
parecer = md5(funcao((C8 / "fechamento/sql/focal.parte.sql").read_text(), "c8_parecer"))
# as que chamam ou são chamadas: conferidas e nunca tocadas. motor_ciclo: corpo do HML e corpo do contrato, com comentários
VIZ = [("pts_hml.c8_conciliar(text,boolean,boolean)", ["0ea2ed707c41b45f7820eed1274b33ab"], V, "jsonb", True), ("pts_hml.c8_parecer(text,jsonb)", [parecer], S, "jsonb", True),
       ("pts_hml.motor_ciclo()", ["2501373d63decd32b752cf719332655c", "b9cc11492cfa70ece9462b69ff51b148"], "plpgsql v definer search_path=pts_hml, extensions, pg_catalog", "jsonb", False),
       ("pts_hml.vigia_sem_resposta()", ["42b89d67ae2be313435dc3beceb11279"], "plpgsql v definer search_path=pts_hml, pg_temp", "jsonb", False)]
ANTES = [(n, [md5(antes[k])], a, r, True) for n, k, a, r in TROCA] + VIZ
DEPOIS = [(n, [md5(funcao(novo, k))], ATR_NOVO.get(k, a), r, True) for n, k, a, r in TROCA + NOVAS] + VIZ
CERTO = """md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = f.ret::regtype and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))"""
LIDO = "concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão'))"
def de(fs): return "(values\n" + ",\n".join(f"    ('{n}', array[{', '.join(map(repr, m))}], '{a}', '{r}', {str(c).lower()})" for n, m, a, r, c in fs) + """) f(nome, m, a, ret, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang"""
def trava(fs, msg): return f"""  select string_agg(f.nome || ' (lido: ' || {LIDO} || ')', '; ') into q from {de(fs)}
   where ({CERTO}) is not true;
  if q is not null then raise exception 'C-8 rodada nova: {msg}: %. Nada mudou', q; end if;
"""
CHAVES = "'c8_focal', 'c8_estados_central', 'c8_nativos'"
CHAVE = f"  if exists (select 1 from pts_hml.config where chave in ({CHAVES})) then raise exception 'C-8 rodada nova: há chave do C-8 ligada. Nada mudou: rodar com as chaves ausentes'; end if;\n"
SOBRA = "  select string_agg(p.oid::regprocedure::text, ', ') into q from pg_proc p where p.pronamespace = 'pts_hml'::regnamespace and p.proname in (" + ", ".join(f"'{k}'" for _, k, _, _ in NOVAS) + ");\n  if q is not null then raise exception 'C-8 rodada nova: já existe %. Nada mudou', q; end if;\n"
GUARDA = "  perform set_config('c8.dispensadas', coalesce((select string_agg(id, ', ' order by id) from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id)), ''), true);\n"
PERDEU = "  select string_agg(i, ', ') into q from unnest(string_to_array(current_setting('c8.dispensadas'), ', ')) i where not pts_hml.c8_dispensa(i);\n"
ida = f"""-- C-8 · rodada nova: entrega nova depois de "executada" mantém a dispensa do revisor legado, só com prova do ciclo nativo (achado residual do D3, ORD-20261227-LD50NJTT)
-- ORD-20261227-0FZ8FS3X · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 rodadas de 58fa2e0 e o retorno nativo. Gerado por montar.py: não editar à mão.
-- Troca 2 corpos (c8_dispensa, c8_foco) e cria 3 funções fechadas. Não toca c8_conciliar, c8_parecer, motor, vigia, tarefa, caixa, chave, agenda, tabela nem gatilho. Tudo ou nada.
begin;
do $c8$ declare q text; begin
{CHAVE}{SOBRA}  if to_regclass('joana_memoria.retornos') is null or to_regclass('joana_memoria.retorno_ordens') is null then raise exception 'C-8 rodada nova: o retorno nativo não está instalado. Nada mudou'; end if;
{trava(ANTES, 'corpo, atributo, dono ou permissão não é o conferido')}{GUARDA}end $c8$;

{novo}
do $c8$ declare q text; begin
{trava(DEPOIS, 'o resultado não é o esperado')}{PERDEU}  if q is not null then raise exception 'C-8 rodada nova: a troca derrubaria a dispensa já comprovada de %. Nada mudou', q; end if;
end $c8$;
commit;
"""
volta = f"""-- Volta de c8_rodada_nova.sql: devolve letra por letra c8_dispensa (58fa2e0) e c8_foco (8f54d986) e retira as 3 funções novas. Rodar ANTES das outras voltas do C-8. Gerado por montar.py: não editar à mão.
-- Se houver agenda chamando c8_nativos_passo, retirar antes. Notas de rodada já gravadas ficam na cadeia.
-- Se alguma tarefa perder a dispensa com o corpo antigo, recusa e diz qual: o vigia acionaria o revisor em até 5 min.
-- Para voltar assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';
begin;
do $c8$ declare q text; begin
{CHAVE}{trava(DEPOIS, 'o que está instalado não é este delta')}{GUARDA}end $c8$;
{antes['c8_dispensa']}{antes['c8_foco']}drop function pts_hml.c8_nativos_passo(); drop function pts_hml.c8_rodada(text, boolean); drop function pts_hml.c8_vigente(text);
do $c8$ declare q text; begin
{trava(ANTES, 'a volta não devolveu o de antes')}{PERDEU}  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 rodada nova: a volta faria o vigia acionar o revisor de %. Nada mudou', q; end if;
end $c8$;
commit;
"""
def linhas(rot, fs): return f"select '{rot} ' || f.nome as item, ({CERTO}) is true as ok, {LIDO} as lido\n  from {de(fs)}"
conferir = f"""-- Conferência SÓ LEITURA. Gerado por montar.py: não editar à mão. Rodar com o mesmo usuário que vai instalar.
-- ANTES de instalar: linhas "antes:", "ausente:", "chave:", "nativa:" e "caso:" todas true. DEPOIS: "depois:", "chave:", "nativa:" e "caso:" todas true. Qualquer outra coisa: parar e trazer a coluna lido.
{linhas('antes:', ANTES)} union all
{linhas('depois:', DEPOIS)} union all
select 'ausente: ' || k, to_regprocedure(k) is null, coalesce(to_regprocedure(k)::text, 'ausente') from unnest(array[{', '.join(repr(n) for n, *_ in NOVAS)}]) k union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array[{CHAVES}]) k union all
select 'nativa: ' || k, to_regclass(k) is not null, coalesce(to_regclass(k)::text, 'ausente') from unnest(array['joana_memoria.retornos', 'joana_memoria.retorno_ordens']) k union all
select 'caso: TSK-20261226-WW8YZH executada e dispensada, 0 acionamento, 0 reenvio, 0 aviso', c.lido = 'executada true 0/0/0', c.lido from (select concat_ws(' ', (select estado from pts_hml.tarefas where id = i), pts_hml.c8_dispensa(i)::text,
  concat_ws('/', (select count(*) from pts_hml.acionamentos where tarefa = i and agente in ((select revisor from pts_hml.tarefas where id = i), pts_hml.cfg('agente_auditoria') #>> '{{}}')), (select count(*) from pts_hml.caixa where tarefa = i and dados ? 'reenvio_de'), (select count(*) from pts_hml.decisoes where tarefa = i and motivo = 'agente_parado'))) as lido
  from (values ('TSK-20261226-WW8YZH')) v(i)) c
order by 1;
"""
saida = {"c8_rodada_nova.sql": ida, "c8_rodada_nova_volta.sql": volta, "conferir_rodada_nova.sql": conferir}
if "--conferir" in sys.argv: sys.exit(0 if all((D / n).read_text() == t for n, t in saida.items()) else 1)
for n, t in saida.items(): (D / n).write_text(t)
for n, m, *_ in ANTES[:2] + DEPOIS[:5]: print(n, m[0])
