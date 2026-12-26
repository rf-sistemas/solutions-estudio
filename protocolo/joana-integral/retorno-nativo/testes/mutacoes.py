# Defeitos plantados: cada um troca UM trecho do SQL ou da função e o teste indicado tem de reprovar. Chamado por mutacoes.sh (bancada já montada).
import os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
RN, X, PSQL, FN, QUI = (os.environ[k] for k in ("RN", "X", "PSQL", "FUNCAO_RN", "QUI")); S = open(RN + "/sql/retorno_nativo.sql").read()
M = [  # nome, arquivo, trecho, troca, teste
 ("evento antigo entra na fila", "sql", "or p_atividade <= joana_memoria._ret_cfg('retorno_desde')::bigint then return false", "then return false", "^RN-13"),
 ("evento de antes de religar vale", "sql", "if r.atividade <= joana_memoria._ret_cfg('retorno_desde')::bigint then", "if false then", "^RN-13"),
 ("sem prazo máximo do evento", "sql", "if r.em < now() - make_interval(hours => joana_memoria._ret_cfg('retorno_max_horas')::int) then", "if false then", "^RN-13"),
 ("desligado não segura", "sql", "if not joana_memoria._ret_ligado() then return jsonb_build_object('acao'", "if false then return jsonb_build_object('acao'", "^RN-13"),
 ("mensagem não lida ignorada", "sql", "nl := joana_memoria._enc_nao_lida(i.protocolo, i.autorizada_seq); if nl is not null", "nl := null; if nl is not null", "^RN-1[45]"),
 ("veto ignorado", "sql", "else joana_memoria._ret_veto(i) end;", "else null end;", "^RN-14"),
 ("prossiga de outro pedido libera", "sql", "~ ('\\ymensagem ' || i.seq || '\\y')", "~ 'mensagem'", "^RN-14"),
 ("parecer sem canal assinado vale", "sql", "if not coalesce((public.pts_central_d4('parecer_autenticado'", "if false and not coalesce((public.pts_central_d4('parecer_autenticado'", "^RN-08"),
 ("parecer de outra ordem vale", "sql", "m[2] <> o.ordem_id or m[3]", "m[3]", "^RN-08"),
 ("parecer de outro commit vale", "sql", " or m[3] is distinct from alvo then", " then", "^RN-08"),
 ("dois pareceres valem", "sql", "or array_length(string_to_array(det, 'PARECER:'), 1) <> 2 or", "or", "^RN-08"),
 ("ramo alheio vale", "sql", " or m[2] <> 'entrega/' || lower(o.ordem_id) then", " then", "^RN-09"),
 ("duas entregas valem", "sql", "or array_length(string_to_array(det, 'ENTREGA:'), 1) <> 2 or", "or", "^RN-09"),
 ("sessão trocada vale", "sql", "or a.sessao is null or a.sessao is distinct from (select", "or false and a.sessao is distinct from (select", "^RN-09"),
 ("rodadas sem limite", "sql", "if n >= maxr then", "if false then", "^RN-10"),
 ("impedimento tratado como superado", "sql", "if o.estado <> 'impedida' then return", "if true then return", "^RN-11"),
 ("PTS divergente ignorado", "sql", "if t.id is null or t.projeto <> i.projeto or t.bloqueio is not null or t.estado not in", "if t.id is null or false and t.estado not in", "^RN-12"),
 ("Central divergente ignorada", "sql", "if o.estado <> 'concluida' then return", "if false then return", "^RN-12"),
 ("outra via ignorada", "sql", "x.id > o.id and x.tipo in ('executar', 'auditar', 'revisar')", "false", "^RN-16"),
 ("ordem de outra via na mesma tarefa entra", "sql", "join joana_memoria.intencoes i on i.id = joana_memoria._ret_intencao(o.ordem_id)\n", "join joana_memoria.intencoes i on i.tarefa = o.tarefa\n", "^RN-16"),
 ("escopo * aceito para o D3", "sql", "if (j.escopo is not null or g is not null) and not coalesce(j.escopo ? p_tarefa, false) then", "if j.escopo is not null and not (j.escopo ? p_tarefa) then", "^RN-06"),
 ("saldo não conferido", "sql", "if not coalesce((s->>'pode')::boolean, false) then", "if false then", "^RN-06"),
 ("limite diário ignorado", "sql", ">= joana_memoria._ret_cfg('retorno_max_dia')::int then", ">= 999 then", "^RN-06"),
 ("sem pré-checagem da Central", "sql", "el := joana_memoria._ret_elegivel(novo->>'para', r.tarefa, q.ordem_id); if not (el->>'pode')::boolean then", "el := joana_memoria._ret_elegivel(novo->>'para', r.tarefa, q.ordem_id) || jsonb_build_object('fim', now() + interval '3 hours'); if false then", "^RN-(05|07)"),
 ("código da ordem não é reaproveitado", "sql", "'ordem_id', case when not reemitir then q.ordem_id end)", "'ordem_id', null)", "^RN-04"),
 ("ordem já acionada é ignorada", "sql", "  if z.id is not null then\n    if z.estado in", "  if false then\n    if z.estado in", "^RN-(04|02)"),
 ("reserva viva ignorada", "sql", "if r.reserva_ate > clock_timestamp() then return", "if false then return", "^RN-20"),
 ("reserva alheia emite", "sql", "if r.reserva is null or r.reserva is distinct from p->>'reserva' then", "if false then", "^RN-20"),
 ("ordem adulterada emitida", "sql", "'joana', q.texto) or q.finalidade", "'joana', x->>'texto') or q.finalidade", "^RN-20"),
 ("autoria não exigida pelo banco", "sql", "if q.tipo = 'auditar' and (cf->>'commit'", "if false and (cf->>'commit'", "^RN-20"),
 ("porta sem segredo", "sql", "and s.decrypted_secret = coalesce(p->>'segredo', '')", "", "^RN-20"),
 ("nova conferência na emissão retirada", "sql", "v := joana_memoria._ret_avaliar(r.atividade, true);\n", "v := jsonb_build_object('acao', case op when 'emitir_ordem' then 'emitir' else 'acionar' end, 'ordem_id', (select ordem_id from joana_memoria.retorno_ordens where atividade = r.atividade), 'finalidade', 'auditoria-1', 'commit', repeat('a', 40), 'id', (select id from pts_hml.ordens where ordem_id = (select ordem_id from joana_memoria.retorno_ordens where atividade = r.atividade)));\n", "^RN-15"),
 ("falha do ciclo derruba a Central", "sql", "exception when others then raise warning 'retorno nativo: atividade % fica para a recuperação (%)', new.id, sqlerrm; end;", "end;", "^RN-21"),
 ("recuperação não varre o que o gatilho perdeu", "sql", "if joana_memoria._ret_entrar(x.id, 'recuperacao') then e := e + 1; end if;", "null;", "^RN-03"),
 ("recuperação não chama de novo", "sql", "then perform joana_memoria._ret_chamar(x.atividade); c := c + 1; ja", "then c := c + 1; ja", "^RN-0[34]"),
 ("achado do D3 vai cru", "sql", "coalesce(pts_hml._joana_limpar(translate(regexp_replace(det, '^\\s*PARECER:[^\\n]*', ''), '[]', '()'), 1200),", "coalesce(det,", "^RN-17"),
 ("ordem vencida não é refeita", "sql", "end if; reemitir := true;", "end if; return novo || jsonb_build_object('acao', 'aguardar', 'codigo', 'x');", "^RN-23"),
 ("ordem cancelada é reemitida", "sql", "if z.estado in ('cancelada', 'recusada') then return", "if false then return", "^RN-23"),
 ("aviso muda a situação do pedido", "sql", "r.em - interval '1 millisecond')", "clock_timestamp())", "^RN-01"),
 ("aviso repetido a cada falha", "sql", "'retorno:' || r.atividade || ':' || p_chave", "'retorno:' || clock_timestamp()", "^AC-51"),
 ("A-1 sem a vez na reserva", "sql", "vez := joana_memoria._ret_vez(r.atividade, v->>'para');\n", "vez := null;\n", "^AC-1[1-4]"),
 ("A-1 reserva viva de outro não conta", "sql", "limit 1; if k is not null then return k; end if;\n  select * into r", "limit 1;\n  select * into r", "^AC-18"),
 ("A-1 fila por ordem inversa", "sql", "and (x.fila_em, x.atividade) < (r.fila_em, r.atividade)", "and (x.fila_em, x.atividade) > (r.fila_em, r.atividade)", "^AC-15"),
 ("A-1 quem falhou fica na frente", "sql", "fila_em = case when v->>'codigo' in ('autoria', 'emissao_falhou', 'nao_acionada') then clock_timestamp() else fila_em end,", "fila_em = fila_em,", "^AC-15"),
 ("A-1 espera longa calada", "sql", "perform joana_memoria._ret_avisar(lento, 'espera'", "perform length('espera'", "^AC-16"),
 ("A-2 consulta segura como antes", "sql", " and not (l.efeito = 'duvida' and joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo))", "", "^AC-22"),
 ("A-2 toda dúvida é consulta", "sql", "and joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo))", ")", "^AC-23"),
 ("A-2 palavra desconhecida passa", "sql", "and not (anda and w = any (ped)) then return false; end if;", "and false then return false; end if;", "^AC-21"),
 ("A-2 veto também é reclassificado", "sql", "not (l.efeito = 'duvida' and joana_memoria._ret_consulta(e.texto, i.titulo || ' ' || i.objetivo))", "l.efeito = 'duvida'", "^AC-23"),
 ("A-3 sem trava da tarefa", "sql", "perform pg_advisory_xact_lock(hashtext('joana_retorno:tarefa:' || new.tarefa));", "null;", "^AC-36"),
 ("A-3 outra via não é conferida", "sql", "if dup is not null then m := 'a entrega '", "if dup is not null and nossa then m := 'a entrega '", "^AC-31"),
 ("A-3 auditoria concluída não conta", "sql", " or x.estado = 'concluida' and not re)", ")", "^AC-31"),
 ("A-3 sem vínculo não conta", "sql", "return coalesce(substring(lower(t) from '\\y([0-9a-f]{40})\\y'), ult);", "return coalesce(substring(lower(t) from '\\y([0-9a-f]{40})\\y'), md5(t));", "^AC-31"),
 ("A-3 qualquer entrega é a mesma", "sql", "is not distinct from alvo order by", "is not null order by", "^AC-35"),
 ("A-3 correção em dobro passa", "sql", "if dup is not null then m := 'a correção", "if false then m := 'a correção", "^AC-35"),
 ("A-4 auditoria impedida ignorada", "sql", "if ant.estado = 'impedida' then return", "if false then return", "^AC-41"),
 ("A-4 espera calada", "sql", "'autoria', 'auditoria_impedida', 'auditoria_em_curso',", "'autoria',", "^AC-4"),
 ("A-4 parecer antigo gera correção", "sql", "and position('commit=' || alvo in coalesce(b.detalhe, '')) = 0) then", "and false) then", "^AC-42"),
 ("A-4 mesma entrega auditada de novo", "sql", "if alvo = m[3] then return", "if false then return", "^AC-43"),
 ("A-5 falha de um derruba todos", "sql", "exception when others then f := f + 1; perform joana_memoria._ret_falhou(x.atividade, sqlerrm); end; end loop;", "end; end loop;", "^AC-51"),
 ("A-5 falha na entrada derruba todos", "sql", "exception when others then f := f + 1; raise warning 'retorno nativo: a atividade % não entrou (%)', x.id, sqlerrm; end; end loop;", "end; end loop;", "^AC-53"),
 ("A-5 evento quebrado mantém a vez", "sql", "and not exists (select 1 from joana_memoria.retorno_passos p where p.atividade = x.atividade and p.passo = 'falha' and p.em > clock_timestamp() - interval '10 minutes') order by", "order by", "^AC-52"),
 ("função ignora conflito de autoria", "js", 'if (conferencia.d3) codigo = "conflito_de_interesse"; else if', "if", "^RN-19"),
 ("função não confirma a resposta perdida", "js", "try { c = await f(); } catch { c = await f(); }", "c = null;", "^RN-18"),
]
EQUIV = set()
def um(k):
    nome, arq, a, b, t = M[k]; db = f"rnm{k}"; env = dict(os.environ, MOLDE_RN="rn")
    if arq == "sql":
        if S.count(a) != 1: return nome, "ÂNCORA", S.count(a)
        f = f"{X}/m{k}.sql"; open(f, "w").write(S.replace(a, b)); os.chmod(f, 0o644); c = PSQL.split()
        subprocess.run(c + ["-q", "-c", f"create database {db} template jn183"], check=True); r = subprocess.run(c + ["-d", db, "-q", "-v", "ON_ERROR_STOP=1", "-f", f], capture_output=True, text=True)
        if r.returncode: return nome, "NÃO INSTALA", r.stderr[-200:]
        env["MOLDE_RN"] = db
    else:
        d = f"{X}/fn{k}/"; shutil.copytree(FN, d); f = d + "retorno.mjs"; s = open(f).read()
        if s.count(a) != 1: return nome, "ÂNCORA", s.count(a)
        open(f, "w").write(s.replace(a, b)); env["FUNCAO_RN"] = d
    r = subprocess.run(["node", "--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=spec", "--test-name-pattern=" + t, QUI + ("/achados.test.mjs" if "AC" in t else "/retorno.test.mjs")], capture_output=True, text=True, env=env)
    falhas = sorted(set(re.findall(r"^✖ ((?:RN|IN|AC)-\d+)", r.stdout, re.M))); ok = re.search(r"^ℹ pass (\d+)", r.stdout, re.M)
    return nome, ("REPROVADO" if falhas else "PASSOU"), ",".join(falhas) or (ok and ok.group(1))
so = [int(x) for x in sys.argv[1:]] or range(len(M)); ruins = 0
with ThreadPoolExecutor(6) as ex:
    for nome, sit, d in ex.map(um, so):
        esperado = "PASSOU" if nome in EQUIV else "REPROVADO"; ruins += sit != esperado; print(f"{'ok ' if sit == esperado else 'XX '} {nome}: {sit} ({d})" + (" · equivalente" if nome in EQUIV else ""), flush=True)
print(f"BASE={os.environ.get('BASE', 'r91')} defeitos: {len(list(so)) - ruins} como esperado, {ruins} fora"); sys.exit(1 if ruins else 0)
