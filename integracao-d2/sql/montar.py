#!/usr/bin/env python3
"""Gera d2_integracao.sql e d2_integracao_volta.sql a partir das definições REAIS do HML (base/funcoes-hml.json), por trocas de texto conferidas.
Cada troca tem de casar o número exato de vezes; se a função do HML mudar, a montagem PARA. --conferir: só diz se os .sql são a montagem exata."""
import json, re, sys, hashlib, pathlib
AQ = pathlib.Path(__file__).parent; B = json.loads((AQ / "base/funcoes-hml.json").read_text())
D1, D2 = "'dev1-claude'", "'desenvolvedor-2'"; DOIS = f"({D1}, {D2})"

def nomear(sql, expr):
    """dentro de texto entre aspas simples, 'D1' vira o nome do executor; comentário não é tocado"""
    out, i, n = [], 0, 0
    while i < len(sql):
        if sql.startswith("--", i):
            j = sql.find("\n", i); j = len(sql) if j < 0 else j; out.append(sql[i:j]); i = j; continue
        if sql[i] == "'":
            j = i + 1
            while True:
                j = sql.index("'", j)
                if sql[j:j + 2] == "''": j += 2; continue
                break
            t = sql[i:j + 1]; k = len(re.findall(r"\bD1\b", t)); n += k
            out.append(re.sub(r"\bD1\b", "' || " + expr + " || '", t) if k else t); i = j + 1; continue
        out.append(sql[i]); i += 1
    return "".join(out), n

# função → [(antes, depois, vezes)], e opcionalmente (expressão do nome, quantos D1 em texto)
T = {
 "joana_memoria._enc_elegivel": ([
    ("declare j pts_hml.janelas;", f"declare ex text := joana_memoria._enc_executor(p_tarefa); j pts_hml.janelas;", 1),
    (f"agentes ? {D1}", "agentes ? ex", 1), (f"_central_saldo({D1})", "_central_saldo(ex)", 1), (f"x->>'agente' = {D1}", "x->>'agente' = ex", 1)], ("joana_memoria._dev(ex)", 9)),
 "joana_memoria._enc_redisparo": ([], ("joana_memoria._dev(o.para)", 2)),
 "joana_memoria._enc_conciliar": ([], ("joana_memoria._dev(i.executor)", 1)),
 "joana_memoria._enc_json": ([("'motivo_codigo', i.motivo_codigo,", f"'executor', case when i.executor <> {D1} then i.executor end, 'motivo_codigo', i.motivo_codigo,", 1)], None),
 "joana_memoria._ret_veto": ([("_ret_consulta(e.texto,", "_ret_consulta(joana_memoria._enc_citado(e.texto, i.executor),", 1), ("_ret_nao_duplicar(e.texto)", "_ret_nao_duplicar(joana_memoria._enc_citado(e.texto, i.executor))", 1),
    ("_ret_consulta(y.texto,", "_ret_consulta(joana_memoria._enc_citado(y.texto, i.executor),", 1)], None),
 "joana_memoria._ret_avaliar": ([(f"o.para = {D1}", "o.para = i.executor", 2), (f"'para', {D1}", "'para', i.executor", 1)], ("joana_memoria._dev(i.executor)", 2)),
 "joana_memoria._ret_elegivel": ([(f"case p_agente when {D1} then 'D1' else 'D3' end", "joana_memoria._dev(p_agente)", 1)], None),
 "joana_memoria._ret_fila": ([(f"case v->>'para' when {D1} then 'D1' else 'D3' end", "joana_memoria._dev(v->>'para')", 1)], None),
 "joana_memoria._ret_vez": ([(f"x.agente = case p_para when 'desenvolvedor-3' then {D1} else 'desenvolvedor-3' end", f"case p_para when 'desenvolvedor-3' then x.agente in {DOIS} else x.agente = 'desenvolvedor-3' end", 1)], None),
 "joana_memoria._ret_ordem_unica": ([(f"('desenvolvedor-3', {D1})", f"('desenvolvedor-3', {D1}, {D2})", 1), (f"new.para = {D1}", f"new.para in {DOIS}", 1)], None),
 "public.joana_encaminhar": ([
    ("nl bigint; ef text;", "nl bigint; ef text; ex text; sd jsonb;", 1),
    # limite individual (como o D1 fez no ciclo e na missão): o D2 usa o saldo dele na Central, sem leitura não sai; o D1 segue com o limite de sempre, sem contar o que é do D2
    ("    select count(*) into n from joana_memoria.intencoes y where y.em > now() - interval '24 hours' and y.tarefa is not null;\n    if n >= (select", """    if ex = 'desenvolvedor-2' then sd := pts_hml._central_saldo(ex);
      if coalesce((sd->>'saldo_24h')::int, 0) <= 0 then return jsonb_build_object('status', 409, 'codigo', 'limite_dia', 'erro', case when sd->>'saldo_24h' is null then 'não deu para ler o limite do D2 na Central' else 'limite individual de 24 h do D2 na Central atingido (' || (sd->>'usados_24h') || ' de ' || (sd->>'teto_24h') || ')' end); end if; end if;
    select count(*) into n from joana_memoria.intencoes y where y.em > now() - interval '24 hours' and y.tarefa is not null and y.executor = 'dev1-claude';
    if ex = 'dev1-claude' and n >= (select""", 1),
    # o banco relê o texto gravado e decide o executor; a função e o modelo não escolhem
    ("joana_memoria._enc_comando(ev.texto) and not joana_memoria._enc_condicao(ev.texto)   -- r9 I-1", "joana_memoria._enc_comando(joana_memoria._enc_lido(ev.texto)) and not joana_memoria._enc_condicao(ev.texto)   -- r9 I-1", 1),
    ("    -- r6 I-4: veto, desistência ou dúvida DEPOIS da autorização vence", """    ex := joana_memoria._enc_destino(ev.texto);   -- D2: só pelo comando explícito "Encaminhe ao D2:"; todo o resto é D1, como antes
    if ex = 'desenvolvedor-2' and x->>'por' is distinct from 'comando' then return jsonb_build_object('status', 409, 'codigo', 'sem_autorizacao', 'erro', 'pedido ao D2 só sai com o comando explícito, sem condição'); end if;
    if ex = 'desenvolvedor-2' and not joana_memoria._d2_ligado() then return jsonb_build_object('status', 409, 'codigo', 'd2_desligado', 'erro', 'o D2 ainda não está ligado para receber pedidos por aqui; nada foi encaminhado, nem ao D1'); end if;
    -- r6 I-4: veto, desistência ou dúvida DEPOIS da autorização vence""", 1),
    ("autorizada_seq, autorizada_sha256, autorizada_por)\n      values (pd.protocolo,", "autorizada_seq, autorizada_sha256, autorizada_por, executor)\n      values (pd.protocolo,", 1),
    ("p #>> '{autorizacao,por}') returning * into i;", "p #>> '{autorizacao,por}', ex) returning * into i;", 1),
    (f"'executor', {D1}, 'revisor'", "'executor', i.executor, 'revisor'", 1), (f"'para', {D1}, 'tipo', 'executar'", "'para', i.executor, 'tipo', 'executar'", 1),
    (f"(i.ordem_id, i.tarefa, {D1}, 'executar'", "(i.ordem_id, i.tarefa, i.executor, 'executar'", 1),
    ("'protocolo', z.protocolo, 'tarefa', z.tarefa)", "'protocolo', z.protocolo, 'tarefa', z.tarefa, 'executor', z.executor)", 1)], None),
 "pts_hml._jd_precisa": ([
    (f"p_agente = {D1} and to_regclass", f"p_agente in {DOIS} and to_regclass", 2),
    ("in ('sem_janela', 'janela_curta', 'janela', 'teto_24h'))$q$ into r using corte;", "in ('sem_janela', 'janela_curta', 'janela', 'teto_24h') and i.executor = $2)$q$ into r using corte, p_agente;", 1),
    ("where x.decisao = 'corrigir' and x.estado not in ('feito', 'encerrado') and x.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and x.entrou_em > now() - interval '72 hours' and x.entrou_em > $1)$q$ into r using corte;",
     "where x.decisao = 'corrigir' and x.estado not in ('feito', 'encerrado') and x.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta') and x.entrou_em > now() - interval '72 hours' and x.entrou_em > $1\n        and (select i.executor from joana_memoria.intencoes i where i.id = x.intencao) = $2)$q$ into r using corte, p_agente;", 1)], None),
 "joana_memoria._intencao_protegida": ([("new.projeto, new.texto_sha256,", "new.projeto, new.executor, new.texto_sha256,", 1), ("old.projeto, old.texto_sha256,", "old.projeto, old.executor, old.texto_sha256,", 1)], None),
 # L1 do inventário do D1: o botão antigo "Entregar credencial" (atividade.html) trocaria a chave e o token do D2 em uso. Só recusa com o d2-hml ATIVO
 "pts_hml.gerar_credencial": ([("  select count(*) + 1 into n from pts_hml.chaves", "  if p_emissor = 'd2-hml' and (select ativo from pts_hml.emissores where id = p_emissor) then return jsonb_build_object('status',409,'erro','o D2 está em uso com a credencial da tela credencial-d2.html; desligar o D2 antes de trocar'); end if;\n  select count(*) + 1 into n from pts_hml.chaves", 1)], None),
 "pts_hml.d1_vencida_ciclo": ([(f"x.para = {D1}", f"x.para in {DOIS}", 1)], None),
}
AUX = """
-- quem executa cada pedido do titular. Os que já existem são todos do D1
alter table joana_memoria.intencoes add column executor text not null default 'dev1-claude' constraint intencoes_executor_check check (executor in ('dev1-claude', 'desenvolvedor-2'));
alter table joana_memoria.retorno_ordens drop constraint retorno_ordens_check;
alter table joana_memoria.retorno_ordens add constraint retorno_ordens_check check ((para = 'desenvolvedor-3' and tipo = 'auditar') or (para in ('dev1-claude', 'desenvolvedor-2') and tipo = 'executar'));
insert into joana_memoria.config (chave, valor, por) values ('d2_executor', 'false', 'd2-integracao');   -- nasce DESLIGADO

create function joana_memoria._dev(a text) returns text language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $f$ select case a when 'dev1-claude' then 'D1' else 'D' || right(a, 1) end $f$;
create function joana_memoria._d2_ligado() returns boolean language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$ select coalesce((select c.valor = 'true'::jsonb from joana_memoria.config c where c.chave = 'd2_executor'), false) $f$;
create function joana_memoria._enc_executor(p_tarefa text) returns text language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $f$ select coalesce((select i.executor from joana_memoria.intencoes i where i.tarefa = p_tarefa), 'dev1-claude') $f$;
-- a MESMA gramática do comando ao D1 (_enc_comando), com o destinatário trocado. Texto que não seja comando ao D2 volta igual
create function joana_memoria._enc_lido(t text) returns text language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $f$
  select case when n ~ a then regexp_replace(n, a, '\\1d1\\2') when n ~ b then regexp_replace(n, b, '\\1d1\\2') else t end from (select joana_memoria._enc_norm(t) n,
    '^((?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor)[,!.]? ?)*(?:encaminhe|mande|envie)(?: (?:isso|este pedido|esse pedido))? (?:ao|para o|pro|pra o) )(?:d2|dev ?2|desenvolvedor 2)((?:,? por favor)? ?(?::|\\n))' a,
    '((?:,| e|, e) (?:pode )?(?:encaminhe|encaminhar|mande|mandar|passe|passar|envie|enviar) (?:(?:isso|ele|tudo) )?(?:ao|para o|pro|pra o|pra) )d2([.!]*)$' b) x $f$;
create function joana_memoria._enc_destino(t text) returns text language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $f$
  select case when not joana_memoria._enc_comando(t) and joana_memoria._enc_comando(joana_memoria._enc_lido(t)) then 'desenvolvedor-2' else 'dev1-claude' end $f$;
-- pergunta de andamento sobre pedido do D2 ("o D2 já terminou?") é lida como a do D1
create function joana_memoria._enc_citado(t text, p_executor text) returns text language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $f$
  select case when p_executor = 'desenvolvedor-2' then regexp_replace(joana_memoria._enc_norm(t), '\\y(?:d2|dev ?2|desenvolvedor 2)\\y', 'd1', 'g') else t end $f$;
revoke all on function joana_memoria._dev(text), joana_memoria._d2_ligado(), joana_memoria._enc_executor(text), joana_memoria._enc_lido(text), joana_memoria._enc_destino(text), joana_memoria._enc_citado(text, text) from public, anon, authenticated, service_role;
"""
FORA = """
drop function joana_memoria._dev(text), joana_memoria._d2_ligado(), joana_memoria._enc_executor(text), joana_memoria._enc_lido(text), joana_memoria._enc_destino(text), joana_memoria._enc_citado(text, text);
alter table joana_memoria.intencoes drop column executor;
alter table joana_memoria.retorno_ordens drop constraint retorno_ordens_check;
alter table joana_memoria.retorno_ordens add constraint retorno_ordens_check check (((para = 'desenvolvedor-3'::text) AND (tipo = 'auditar'::text)) OR ((para = 'dev1-claude'::text) AND (tipo = 'executar'::text)));
delete from joana_memoria.config where chave = 'd2_executor';
"""
def novas():
    N = {}
    for f, (trocas, nome) in T.items():
        s = B[f]["def"]
        assert hashlib.md5(s.encode()).hexdigest() == B[f]["md5"], f
        for a, d, v in trocas:
            assert s.count(a) == v, (f, a[:70], s.count(a), v); s = s.replace(a, d)
        if nome:
            s, n = nomear(s, nome[0]); assert n == nome[1], (f, "D1 em texto", n, nome[1])
        N[f] = s
    return N
def pinos(pares, erro):
    v = ",\n    ".join(f"('{sig}', '{md5}')" for sig, md5 in pares)
    return f"""do $p$ declare r record; begin
  for r in select * from (values
    {v}) x(f, m) loop
    if to_regprocedure(r.f) is null or md5(pg_get_functiondef(to_regprocedure(r.f))) <> r.m then raise exception 'PARAR: % {erro}', r.f; end if; end loop; end $p$;
"""
def montar():
    N = novas(); sig = {f: B[f]["sig"] for f in T}
    cab = "-- GERADO por sql/montar.py. Não editar à mão. D2 no Solutions Estúdio · LABORATÓRIO até parecer do D3 e autorização do Renato.\n-- Uma transação: tudo ou nada. "
    ida = cab + "Instala DESLIGADO: nenhum pedido vai ao D2 e nada muda para o D1.\nbegin;\nset local lock_timeout = '5s';\n"
    ida += "do $p$ begin if exists (select 1 from information_schema.columns where table_schema = 'joana_memoria' and table_name = 'intencoes' and column_name = 'executor') then raise exception 'PARAR: já instalado'; end if; end $p$;\n"
    ida += pinos([(sig[f], B[f]["md5"]) for f in T], "não é a conferida no HML em 27/12/2026; nada foi mudado") + AUX + "".join("\n" + N[f].rstrip() + ";\n" for f in T) + "commit;\n"
    volta = cab + "Devolve o banco ao que era. Recusa se houver pedido do D2.\nbegin;\nset local lock_timeout = '5s';\n"
    volta += "do $p$ begin if to_regprocedure('joana_memoria._d2_ligado()') is null then raise exception 'PARAR: não instalado'; end if;\n  if joana_memoria._d2_ligado() then raise exception 'PARAR: desligar antes (desligar.sql)'; end if;\n  if exists (select 1 from joana_memoria.intencoes where executor <> 'dev1-claude') or exists (select 1 from joana_memoria.retorno_ordens where para = 'desenvolvedor-2') then raise exception 'PARAR: há pedido do D2 na trilha; desligar.sql basta para parar'; end if; end $p$;\n"
    volta += pinos([(sig[f], hashlib.md5(N[f].encode()).hexdigest()) for f in T], "não é a deste delta; nada foi mudado") + "".join("\n" + B[f]["def"].rstrip() + ";\n" for f in T) + FORA + "commit;\n"
    return {"d2_integracao.sql": ida, "d2_integracao_volta.sql": volta}
if __name__ == "__main__":
    M = montar()
    if "--conferir" in sys.argv: sys.exit(0 if all((AQ / k).read_text() == v for k, v in M.items()) else 1)
    for k, v in M.items(): (AQ / k).write_text(v); print(k, len(v), hashlib.sha256(v.encode()).hexdigest())
