#!/usr/bin/env python3
"""Gera c8_fechamento.sql e c8_fechamento_volta.sql a partir do c8_conciliacao.sql auditado (04cb4fb, sha256 0251bdc2…).
As duas funções existentes saem dele com QUATRO trechos trocados e um acrescentado; a volta as devolve letra por letra."""
import hashlib, pathlib, re, sys
D = pathlib.Path(__file__).resolve().parent
base = (D.parent.parent / "sql" / "c8_conciliacao.sql").read_text()
assert hashlib.sha256(base.encode()).hexdigest() == "0251bdc2e6c4a7ca8f1adcfde74682636533fa02b537024705caacac221cf048", "c8_conciliacao.sql não é o auditado"

def funcao(nome):
    m = re.search(r"^create (?:or replace )?function pts_hml\." + nome + r"\(.*?^end \$\$;\n", base, re.S | re.M)
    return re.sub(r"^create (or replace )?function", "create or replace function", m.group(0))
def corpo(f): return f.split("$$", 2)[1]
def md5(t): return hashlib.md5(t.encode()).hexdigest()
def trocar(f, de, para):
    assert f.count(de) == 1, de
    return f.replace(de, para)

regra, conc = funcao("d1_fato_estado"), funcao("c8_conciliar")
regra2 = trocar(regra, "    if not coord then return '{}'::jsonb; end if;", "    if not coord and pts_hml.c8_foco(p_tarefa) is null then return '{}'::jsonb; end if;   -- ou autorização focal desta tarefa")
c = trocar(conc, "ordens jsonb; base jsonb;\n", "ordens jsonb; base jsonb; foco jsonb; pa jsonb;\n")
c = trocar(c, "  if (pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb then\n    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true (decisão do Renato)'); end if;\n",
"""  foco := pts_hml.c8_foco(p_tarefa);   -- autorização de uma tarefa só; escrita com defeito ou vencida nunca cai na regra geral
  if foco is null and ((pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb or coalesce(pts_hml.cfg('c8_focal') ? p_tarefa, false)) then
    return jsonb_build_object('status', 409, 'gravados', '[]'::jsonb, 'falta', 'C-8 desligado: c8_estados_central não é true e a tarefa não tem autorização focal válida em c8_focal (decisão do Renato)'); end if;
""")
c = trocar(c, "  aut := case when jsonb_typeof(", "  if foco is not null then pa := pts_hml.c8_parecer(p_tarefa, foco); base := base || jsonb_build_object('focal', true, 'parecer', pa->'parecer'); end if;\n  aut := case when foco is not null then foco->>'repo' when jsonb_typeof(")
c = trocar(c, "    when t.bloqueio is not null then", """    when foco is not null and (foco->>'ordem', foco->>'commit') is distinct from (o.ordem_id, it#>>'{entrega,commit}') then 'a autorização focal é de outra ordem ou commit: a entrega que vale é a de ' || o.ordem_id
    when foco is not null and pa->'parecer' is null then coalesce(pa->>'erro', 'parecer não comprovado')
    when t.bloqueio is not null then""")
c = trocar(c, "|| ' sha256 ' || (it#>>'{central,fase_hash}') else", """|| ' sha256 ' || (it#>>'{central,fase_hash}')
        || coalesce('; parecer ' || (pa#>>'{parecer,resultado}') || ' de ' || (pa#>>'{parecer,auditor}') || ' na ordem ' || (pa#>>'{parecer,ordem}') || ', fase ' || (pa#>>'{parecer,fase}') || ' sha256 ' || (pa#>>'{parecer,fase_sha256}') || ', retorno nativo encerrado/apto: só laboratório, não homologa', '') else""")

ATR = {"pts_hml.c8_conciliar(text,boolean,boolean)": ("plpgsql v invoker search_path=pts_hml, extensions, pg_temp", conc, c),
       "pts_hml.d1_fato_estado(text,text)": ("plpgsql s invoker search_path=pts_hml, pg_temp", regra, regra2)}
def pinos(i):
    linhas = ",\n".join(f"    ('{n}', '{md5(corpo(v[i]))}', '{v[0]}')" for n, v in ATR.items())
    return f"""select string_agg(f.nome || ' (lido: ' || coalesce(md5(p.prosrc), 'ausente') || ')', '; ') into q from (values
{linhas}) f(nome, m, a) left join pg_proc p on p.oid = to_regprocedure(f.nome) left join pg_language l on l.oid = p.prolang
   where (md5(p.prosrc), concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';'))) is distinct from (f.m, f.a);"""

ida = f"""-- C-8 · fechamento focal: conclusão E parecer comprovados, UMA tarefa autorizada por vez (ORD-20261227-7VF4KD3V · TSK-20261223-PJCHZD)
-- PROPOSTA, NÃO APLICADA. Exige o C-8 de 04cb4fb já instalado. Gerado por montar.py: não editar à mão.
-- INERTE ao instalar: não grava chave, não liga o C-8 para ninguém e não dá permissão. Sem c8_focal, o comportamento é o de antes.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.c8_foco(text)') is not null or to_regprocedure('pts_hml.c8_parecer(text,jsonb)') is not null then raise exception 'C-8 focal: já instalado. Nada foi aplicado'; end if;
  if exists (select 1 from pts_hml.config where chave = 'c8_focal') then raise exception 'C-8 focal: a chave c8_focal já existe. Nada foi aplicado: a instalação tem de nascer desligada'; end if;
  if to_regclass('joana_memoria.intencoes') is null then raise exception 'C-8 focal: a Joana nativa não está instalada. Nada foi aplicado'; end if;
  {pinos(1)}
  if q is not null then raise exception 'C-8 focal: o C-8 instalado não é o de 04cb4fb: %. Nada foi aplicado', q; end if;
end $c8$;

{(D / 'focal.parte.sql').read_text()}
-- ---------- regra única: um trecho trocado (a trava da chave geral aceita a autorização da tarefa) ----------
{regra2}
-- ---------- conciliador: trava, repositório, parecer e texto do evento ----------
{c}commit;
"""
volta = f"""-- Volta de c8_fechamento.sql: devolve letra por letra as duas funções de 04cb4fb, tira as duas novas e a chave c8_focal.
-- O C-8 de 04cb4fb fica instalado, como estava. Estados já gravados ficam: são eventos da cadeia. Rodar ANTES de c8_conciliacao_volta.sql.
begin;
do $c8$ declare q text; begin
  {pinos(2)}
  if q is not null then raise exception 'C-8 focal: o que está instalado não é este delta: %. Nada mudou', q; end if;
end $c8$;
{conc}
{regra}
drop function pts_hml.c8_parecer(text, jsonb);
drop function pts_hml.c8_foco(text);
delete from pts_hml.config where chave = 'c8_focal';
commit;
"""
def linha(rot, i): return " union all\n".join(f"""select '{rot} {n}' as item, coalesce(md5(p.prosrc) = '{md5(corpo(v[i]))}' and concat_ws(' ', l.lanname, p.provolatile::text, case when p.prosecdef then 'definer' else 'invoker' end, array_to_string(p.proconfig, ';')) = '{v[0]}', false) as ok, coalesce(md5(p.prosrc), 'ausente') as lido
  from (select to_regprocedure('{n}') f) x left join pg_proc p on p.oid = x.f left join pg_language l on l.oid = p.prolang""" for n, v in ATR.items())
conferir = f"""-- Conferência SÓ LEITURA do fechamento focal. Gerado por montar.py: não editar à mão. Nenhuma função nova é chamada.
-- ANTES de instalar: linhas "antes:" e "peça:" todas true. DEPOIS de instalar: linhas "depois:" e "peça:" todas true, e "chave:" ainda true.
-- "agente:" só informa: false = agente automático ligado, e a gravação recusa sem aceite.
{linha('antes: C-8 de 04cb4fb,', 1)} union all
{linha('depois: delta focal,', 2)} union all
select 'chave: ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente') from unnest(array['c8_focal', 'c8_estados_central']) k union all
select 'peça: ' || n, to_regprocedure(n) is not null, coalesce(to_regprocedure(n)::text, 'ausente') from unnest(array['public.pts_central_d4(text,jsonb)', 'joana_memoria._enc_nao_lida(text,bigint)', 'joana_memoria._ret_veto(joana_memoria.intencoes)']) n union all
select 'peça: ' || n, to_regclass(n) is not null, coalesce(to_regclass(n)::text, 'ausente') from unnest(array['joana_memoria.retornos', 'joana_memoria.retorno_ordens', 'joana_memoria.intencoes']) n union all
select 'agente: que o motor acionaria sozinho ' || a.id, not (a.ativo and a.modo <> 'manual'), a.modo || case when a.ativo then ', ativo' else ', inativo' end from pts_hml.agentes a where a.id in ('revisor-auto', pts_hml.cfg('agente_auditoria') #>> '{{}}')
order by 1;
"""
saida = {"c8_fechamento.sql": ida, "c8_fechamento_volta.sql": volta, "conferir_fechamento.sql": conferir}
if "--conferir" in sys.argv:
    sys.exit(0 if all((D / n).read_text() == t for n, t in saida.items()) else 1)
for n, t in saida.items(): (D / n).write_text(t)
