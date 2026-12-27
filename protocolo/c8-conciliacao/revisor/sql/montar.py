#!/usr/bin/env python3
"""Gera c8_revisor.sql, a volta e a conferência. Única fonte dos trechos trocados: a lista TROCAS.
Corpos de partida: c8_conciliar de 8f54d986 (../../fechamento/sql) e motor_ciclo e vigia_sem_resposta do contrato 0011b75 (git)."""
import hashlib, pathlib, re, subprocess, sys
D = pathlib.Path(__file__).resolve().parent; CONTRATO = "0011b750426117e8fdf6094fd6c98f7a53f64ac9"
def md5(t): return hashlib.md5(t.encode()).hexdigest()
def git(arq): return subprocess.run(["git", "-C", str(D), "show", f"{CONTRATO}:supabase/{arq}"], capture_output=True, text=True, check=True).stdout
def corpo(texto, nome):
    m = re.findall(r"function pts_hml\." + nome + r"\([^$]*?\$\$(.*?)\$\$", texto, re.S); assert len(m) == 1, nome; return m[0]
def sem_comentarios(c): return "\n".join(re.sub(r"\s+--.*$", "", l) for l in c.split("\n") if not l.lstrip().startswith("--"))
conc = corpo((D.parent.parent / "fechamento/sql/c8_fechamento.sql").read_text(), "c8_conciliar"); motor = corpo(git("pts_hml_v2_motor.sql"), "motor_ciclo"); vigia = corpo(git("pts_hml_v5_2_vigia.sql"), "vigia_sem_resposta")
C, M, V = "pts_hml.c8_conciliar(text,boolean,boolean)", "pts_hml.motor_ciclo()", "pts_hml.vigia_sem_resposta()"
CORPOS = {C: [conc], M: [motor, sem_comentarios(motor)], V: [vigia]}   # motor: o do contrato e o do HML, sem comentários
ATR = {C: "plpgsql v invoker search_path=pts_hml, extensions, pg_temp", M: "plpgsql v definer search_path=pts_hml, extensions, pg_catalog", V: "plpgsql v definer search_path=pts_hml, pg_temp"}
assert md5(conc) == "283041e7607d06bba0bec666877457c7" and [md5(x) for x in CORPOS[M]] == ["3a960ad7eb472a352aa37f1c018f349a", "2178306662b498e8b29cf3cd003dbb7a"]
TROCAS = [  # função, de, para
 (C, "when acorda is not null and p_acorda_revisor is not true then", "when acorda is not null and p_acorda_revisor is not true and foco is null then"),
 (C, "encerrado = 'C-8: retido, conciliado sem aceite para acionar ' || c.agente\n", "encerrado = 'C-8: retido, ' || coalesce('parecer nativo ' || (pa#>>'{parecer,ordem}') || ' fase ' || (pa#>>'{parecer,fase}') || ' sha256 ' || (pa#>>'{parecer,fase_sha256}') || ' da entrega ' || o.ordem_id, 'conciliado sem aceite para acionar ' || c.agente)\n"),
 (C, "  -- o passo seguinte é só informado,", "  if foco is not null and p_acorda_revisor is not true and t.revisor is not null and not pts_hml.c8_dispensa(p_tarefa) then\n    raise exception 'C-8: a dispensa do revisor não se confirmou. Nada foi gravado' using errcode = 'C8F01'; end if;\n  -- o passo seguinte é só informado,"),
 (M, "motivo = 'agente_parado' and decidido_em is null) then", "motivo = 'agente_parado' and decidido_em is null) and not pts_hml.c8_dispensa(r.tarefa) then"),
 (V, "    continue when r.recebido_em > now() - make_interval(mins => espera);\n", "    continue when r.recebido_em > now() - make_interval(mins => espera);\n    continue when pts_hml.c8_dispensa(r.tarefa);\n"),
]
def novo(f, c):
    for g, de, para in TROCAS:
        if g == f: assert c.count(de) == 1, de; c = c.replace(de, para); assert c.count(para) == 1, para
    return c
ANTES = {f: [md5(c) for c in cs] for f, cs in CORPOS.items()}; DEPOIS = {f: [md5(novo(f, c)) for c in cs] for f, cs in CORPOS.items()}
def estado(p): return f"""  select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
""" + ",\n".join(f"    ('{n}', array[{', '.join(repr(m) for m in ms)}], '{ATR[n]}')" for n, ms in p.items()) + """) f(nome, m, a)
    left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc) = any (f.m) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = f.a
     and pg_get_userbyid(p.proowner) = current_user) is not true;
"""
def trocas(volta): return "  for r in select * from (values\n" + ",\n".join(f"    ({i}, '{f}', $t${b if volta else a}$t$, $t${a if volta else b}$t$)" for i, (f, a, b) in enumerate(TROCAS, 1)) + """) z(n, f, de, para) order by n loop
    d := pg_get_functiondef(r.f::regprocedure);
    if length(d) - length(replace(d, r.de, '')) <> length(r.de) then raise exception 'C-8 revisor: trecho % não está uma única vez em %. Nada mudou', r.n, r.f; end if;
    execute replace(d, r.de, r.para);
  end loop;
"""
ida = f"""-- C-8 · revisor legado: a entrega aprovada pela auditoria nativa não aciona, não reabre e não cobra o revisor da tarefa
-- ORD-20261227-WRCSGYQ8 · TSK-20261223-PJCHZD. PROPOSTA, NÃO APLICADA. Exige o C-8 focal de 8f54d986. Gerado por montar.py: não editar à mão.
-- INERTE ao instalar: sem tarefa gravada pela autorização focal, motor e vigia fazem o mesmo de antes. Não cria chave, permissão, tabela nem gatilho.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.c8_dispensa(text)') is not null then raise exception 'C-8 revisor: já instalado. Nada foi aplicado'; end if;
  if exists (select 1 from pts_hml.config where chave = 'c8_focal') then raise exception 'C-8 revisor: há autorização focal gravada (c8_focal). Nada foi aplicado: a instalação tem de nascer desligada'; end if;
{estado(ANTES)}  if q is not null then raise exception 'C-8 revisor: corpo, atributo ou dono não é o conferido: %. Nada foi aplicado', q; end if;
end $c8$;

{(D / 'dispensa.parte.sql').read_text()}
-- ---------- cinco trechos em três funções; o resto de cada corpo, o dono e as permissões ficam como estão ----------
do $c8$ declare d text; q text; r record; begin
{trocas(False)}{estado(DEPOIS)}  if q is not null then raise exception 'C-8 revisor: o resultado não é o esperado: %. Nada foi aplicado', q; end if;
end $c8$;
commit;
"""
volta = f"""-- Volta de c8_revisor.sql: devolve letra por letra c8_conciliar, motor_ciclo e vigia_sem_resposta e tira c8_dispensa.
-- Rodar ANTES de c8_fechamento_volta.sql. Estados já gravados ficam: são eventos da cadeia. Gerado por montar.py: não editar à mão.
-- CUIDADO: tarefa já dispensada volta a ser cobrada, e o vigia aciona o revisor em até 5 min. Por isso a volta recusa se houver alguma.
-- Para voltar assim mesmo, na mesma sessão, antes deste arquivo:  set c8.aceita_acordar = 'sim';
begin;
do $c8$ declare d text; q text; r record; begin
{estado(DEPOIS)}  if q is not null then raise exception 'C-8 revisor: o que está instalado não é este delta: %. Nada mudou', q; end if;
  select string_agg(id, ', ' order by id) into q from pts_hml.tarefas where estado = 'executada' and pts_hml.c8_dispensa(id);
  if q is not null and current_setting('c8.aceita_acordar', true) is distinct from 'sim' then raise exception 'C-8 revisor: a volta faria o vigia acionar o revisor de %. Nada mudou', q; end if;
{trocas(True)}{estado(ANTES)}  if q is not null then raise exception 'C-8 revisor: a volta não devolveu o corpo de antes: %. Nada mudou', q; end if;
end $c8$;
drop function pts_hml.c8_dispensa(text);
commit;
"""
def linha(rot, p): return " union all\n".join(f"""select '{rot} {n}' as item, coalesce(md5(p.prosrc) = any (array[{', '.join(repr(m) for m in ms)}]) and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = '{ATR[n]}' and pg_get_userbyid(p.proowner) = current_user, false) as ok, coalesce(md5(p.prosrc) || ' ' || pg_get_userbyid(p.proowner), 'ausente') as lido
  from (select to_regprocedure('{n}') f) x left join pg_proc p on p.oid = x.f left join pg_language l on l.oid = p.prolang""" for n, ms in p.items())
disp = md5(corpo((D / "dispensa.parte.sql").read_text(), "c8_dispensa"))
conferir = f"""-- Conferência SÓ LEITURA. Gerado por montar.py: não editar à mão. Rodar com o mesmo usuário que vai instalar.
-- ANTES de instalar: linhas "antes:" e "chave:" todas true. DEPOIS: linhas "depois:" e "chave:" todas true.
{linha('antes:', ANTES)} union all
{linha('depois:', DEPOIS)} union all
select 'depois: pts_hml.c8_dispensa(text)', coalesce((select md5(prosrc) = '{disp}' from pg_proc where oid = to_regprocedure('pts_hml.c8_dispensa(text)')), false), coalesce((select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.c8_dispensa(text)')), 'ausente') union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array['c8_focal', 'c8_estados_central']) k
order by 1;
"""
saida = {"c8_revisor.sql": ida, "c8_revisor_volta.sql": volta, "conferir_revisor.sql": conferir}
if "--conferir" in sys.argv: sys.exit(0 if all((D / n).read_text() == t for n, t in saida.items()) else 1)
for n, t in saida.items(): (D / n).write_text(t)
