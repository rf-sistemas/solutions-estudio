#!/usr/bin/env python3
"""Gera c8_rodadas.sql, a volta e a conferência. Troca UM corpo: c8_dispensa. O corpo de antes sai de ../../revisor/sql (4ca9d57)."""
import hashlib, pathlib, re, sys
D = pathlib.Path(__file__).resolve().parent
def corpo(t): return re.search(r"as \$\$(.*?)\$\$;", t, re.S)[1]
def md5(t): return hashlib.md5(corpo(t).encode()).hexdigest()
nova = (D / "dispensa.parte.sql").read_text(); fonte = (D.parent.parent / "revisor/sql/dispensa.parte.sql").read_text()
antiga = fonte[fonte.index("create function"):fonte.index("revoke all")].replace("create function", "create or replace function", 1)
ANTES, DEPOIS = md5(antiga), md5(nova); assert ANTES == "037ffdc0e871b4e935a1137d93515fec"
# as três que chamam c8_dispensa: conferidas e nunca tocadas. motor_ciclo: corpo do HML e corpo do contrato, com comentários
VIZ = [("pts_hml.c8_conciliar(text,boolean,boolean)", ["0ea2ed707c41b45f7820eed1274b33ab"], "plpgsql v invoker search_path=pts_hml, extensions, pg_temp"),
       ("pts_hml.motor_ciclo()", ["2501373d63decd32b752cf719332655c", "b9cc11492cfa70ece9462b69ff51b148"], "plpgsql v definer search_path=pts_hml, extensions, pg_catalog"),
       ("pts_hml.vigia_sem_resposta()", ["42b89d67ae2be313435dc3beceb11279"], "plpgsql v definer search_path=pts_hml, pg_temp")]
DISP = "pts_hml.c8_dispensa(text)"; ATR = "plpgsql s invoker search_path=pts_hml, extensions, pg_temp"
def tabela(m): return ",\n".join(f"    ('{n}', array[{', '.join(map(repr, ms))}], '{a}', {'true' if fechada else 'false'})" for n, ms, a, fechada in [(DISP, [m], ATR, True)] + [(n, ms, a, n.startswith('pts_hml.c8_')) for n, ms, a in VIZ])
# corpo, linguagem, volatilidade, segurança, search_path, retorno, strict, leakproof, paralelismo, dono e ACL. "fechada" = ninguém além do dono executa
CERTO = """md5(p.prosrc) = any (f.m) and p.proowner = (select oid from pg_roles where rolname = current_user) and not p.proisstrict and not p.proleakproof and p.proparallel = 'u' and p.prokind = 'f' and not p.proretset
     and p.prorettype = (case when f.nome like '%c8_dispensa%' then 'boolean' else 'jsonb' end)::regtype
     and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g where g.grantee <> p.proowner and (f.fechada or g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated')))"""
def de(m): return f"""(values
{tabela(m)}) f(nome, m, a, fechada)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang"""
LIDO = "concat_ws(' ', coalesce(md5(p.prosrc), 'ausente'), 'dono=' || pg_get_userbyid(p.proowner), 'acl=' || coalesce(p.proacl::text, 'padrão'))"
def trava(m, msg): return f"""  select string_agg(f.nome || ' (lido: ' || {LIDO} || ')', '; ') into q from {de(m)}
   where ({CERTO}) is not true;
  if q is not null then raise exception 'C-8 rodadas: {msg}: %. Nada mudou', q; end if;
"""
GUARDA = "  perform set_config('c8.dispensadas', coalesce((select string_agg(id, ', ' order by id) from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id)), ''), true);\n"
PERDEU = "  select string_agg(i, ', ') into q from unnest(string_to_array(current_setting('c8.dispensadas'), ', ')) i where not pts_hml.c8_dispensa(i);\n"
ida = f"""-- C-8 · rodadas: a dispensa do revisor aguenta nova rodada da MESMA entrega e cai só por fato autenticado (achados 1 e 2 do D3)
-- ORD-20261227-UZCKHG6R · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 revisor de 4ca9d57 instalado. Gerado por montar.py: não editar à mão.
-- Troca UM corpo, c8_dispensa. Não toca c8_conciliar, motor, vigia, tarefa, caixa, chave, permissão, tabela nem gatilho. Tudo ou nada.
begin;
do $c8$ declare q text; begin
  if exists (select 1 from pts_hml.config where chave in ('c8_focal', 'c8_estados_central')) then raise exception 'C-8 rodadas: há chave do C-8 ligada. Nada mudou: instalar com as chaves ausentes'; end if;
{trava(ANTES, 'corpo, atributo, dono ou permissão não é o conferido')}{GUARDA}end $c8$;

{nova}
do $c8$ declare q text; begin
{trava(DEPOIS, 'o resultado não é o esperado')}{PERDEU}  if q is not null then raise exception 'C-8 rodadas: a troca derrubaria a dispensa já comprovada de %. Nada mudou', q; end if;
end $c8$;
commit;
"""
volta = f"""-- Volta de c8_rodadas.sql: devolve letra por letra c8_dispensa de 4ca9d57. Rodar ANTES de ../../revisor/sql/c8_revisor_volta.sql. Gerado por montar.py: não editar à mão.
-- Se alguma tarefa perder a dispensa com o corpo antigo, recusa e diz qual: o vigia acionaria o revisor em até 5 min.
-- Para voltar assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';
begin;
do $c8$ declare q text; begin
{trava(DEPOIS, 'o que está instalado não é este delta')}{GUARDA}end $c8$;
{antiga}do $c8$ declare q text; begin
{trava(ANTES, 'a volta não devolveu o de antes')}{PERDEU}  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 rodadas: a volta faria o vigia acionar o revisor de %. Nada mudou', q; end if;
end $c8$;
commit;
"""
def linhas(rot, m): return f"""select '{rot} ' || f.nome as item, ({CERTO}) is true as ok, {LIDO} as lido
  from {de(m)}"""
conferir = f"""-- Conferência SÓ LEITURA. Gerado por montar.py: não editar à mão. Rodar com o mesmo usuário que vai instalar.
-- ANTES de instalar: linhas "antes:", "chave:" e "caso:" todas true. DEPOIS: "depois:", "chave:" e "caso:" todas true. Qualquer outra coisa: parar e trazer a coluna lido.
{linhas('antes:', ANTES)} union all
{linhas('depois:', DEPOIS)} union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array['c8_focal', 'c8_estados_central']) k union all
select 'caso: TSK-20261226-WW8YZH executada no seq 6, dispensada, 2 ordens, 0 acionamento, 0 reenvio, 0 aviso', c.lido = 'executada:6 true 2/0/0/0', c.lido from (select concat_ws(' ', (select estado || ':' || seq from pts_hml.tarefas where id = i), pts_hml.c8_dispensa(i)::text,
  concat_ws('/', (select count(*) from pts_hml.ordens where tarefa = i), (select count(*) from pts_hml.acionamentos where tarefa = i and agente in ((select revisor from pts_hml.tarefas where id = i), pts_hml.cfg('agente_auditoria') #>> '{{}}')), (select count(*) from pts_hml.caixa where tarefa = i and dados ? 'reenvio_de'), (select count(*) from pts_hml.decisoes where tarefa = i and motivo = 'agente_parado'))) as lido
  from (values ('TSK-20261226-WW8YZH')) v(i)) c
order by 1;
"""
saida = {"c8_rodadas.sql": ida, "c8_rodadas_volta.sql": volta, "conferir_rodadas.sql": conferir}
if "--conferir" in sys.argv: sys.exit(0 if all((D / n).read_text() == t for n, t in saida.items()) else 1)
for n, t in saida.items(): (D / n).write_text(t)
print(ANTES, DEPOIS)
