#!/bin/bash
# Defeitos plantados: cada um tem de ser pego pelo teste indicado (e o controle, sem defeito, tem de passar). bash testes/defeitos.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; J=$X/j; mkdir -p "$J"
# arquivo ~ teste ~ trecho ~ troca
cat > "$J/lista" <<'L'
01_liberacao~03~  if not joana_memoria._renato() then return jsonb_build_object('status', 403~  if false then return jsonb_build_object('status', 403
01_liberacao~03~  if not joana_memoria._renato() then raise exception~  if false then raise exception
01_liberacao~03~old.revogado_em is not null or to_jsonb(new)~to_jsonb(new)
01_liberacao~03~if tg_op in ('DELETE', 'TRUNCATE') then~if tg_op = 'TRUNCATE' then
01_liberacao~03~if tg_op in ('DELETE', 'TRUNCATE') then~if tg_op = 'DELETE' then
01_liberacao~03~from public, anon, authenticated, service_role; grant execute~from public; grant execute on function public.central_liberacao(text, jsonb) to service_role; grant execute
01_liberacao~03~|fechado|descricao|vinculo_missao|r09~|descricao|vinculo_missao|r09
01_liberacao~04~when coalesce(pr.repo, '') = '' or~when
01_liberacao~04~when p->>'repositorio' is distinct from pr.repo then~when false then
01_liberacao~04~when md is null and p->>'sistema_inteiro' is distinct from 'true' then~when false then
01_liberacao~04~when exists (select 1 from unnest(ex) a where a = p->>'auditor' or pts_hml.mesmo_emissor(a, p->>'auditor')) then~when false then
01_liberacao~04~when p->>'dados' = 'reais' and not pts_hml.d4_internos(ex || (p->>'auditor') || 'revisor-auto'::text) then~when false then
01_liberacao~04~  if p->>'piloto_concluido' is distinct from 'true' and exists~  if false and exists
01_liberacao~04~when coalesce(p->>'dados', '') not in ('sem_dado_pessoal', 'ficticios', 'reais') then~when false then
01_liberacao~04~when dias is null or dias < 1 then~when dias < 1 then
01_liberacao~05~  if p_emissor <> 'solutions-estudio' then~  if false then
01_liberacao~05~coalesce(p_descricao, ''), '^Missão (MIS-~coalesce(p_descricao, ''), 'Missão (MIS-
01_liberacao~05~ and x.protocolo = c[2] and x.estado = 'ativa';~ and x.protocolo = c[2];
01_liberacao~05~x.codigo = c[1] and x.protocolo = c[2] and~x.codigo = c[1] and
01_liberacao~05~pd.solicitante is distinct from m.solicitante or~
01_liberacao~05~ or m.solicitante::text is distinct from (select x.valor #>> '{}' from joana_memoria.config x where x.chave = 'renato_uid') then~ then
01_liberacao~05~  if to_jsonb(m)->>'projeto_alvo' is distinct from p_projeto then~  if false then
01_liberacao~05~ and x.n = c[3]::int and x.estado = 'pendente';~ and x.n = c[3]::int;
01_liberacao~05~  if not l->'conversas' ? pd.projeto then~  if false then
01_liberacao~05~if not l->'executores' ? p_executor or e->>'executor'~if e->>'executor'
01_liberacao~05~ or e->>'executor' is distinct from p_executor then~ then
01_liberacao~05~  if e->>'auditor' is distinct from l->>'auditor' then~  if false then
01_liberacao~05~and x.etapa = c[3]::int and t.estado not in~and false and t.estado not in
01_liberacao~05~and (l.modulo is null or l.modulo = p_modulo) order~order
01_liberacao~05~create trigger d4_tarefa_liberada after insert on pts_hml.tarefas~create trigger d4_tarefa_liberada after insert on pts_hml.liberacao_alcance
01_liberacao~07~in left(coalesce(p_texto, ''), 7600)) = 0~in left(coalesce(p_texto, ''), 7600)) >= 0
01_liberacao~07~then left(coalesce(p_texto, ''), 7600) || c.c~then left(coalesce(p_texto, '') || c.c, 8000)
01_liberacao~07~#>> '{liberacao,dados}' = 'ficticios' and~#>> '{liberacao,dados}' is not null and
01_liberacao~08~ vivo := pts_hml.d4_tarefa_viva(r.projeto) or~ vivo :=
01_liberacao~08~begin perform pts_hml.d4_liberacao_refletir(); return null; end~begin return null; end
01_liberacao~08~where not e.id = any(precisa) and exists (select 1 from pts_hml.liberacao_alcance x where x.emissor = e.id and x.projeto = r.projeto);~where not e.id = any(precisa);
01_liberacao~06~any(l.executores || l.auditor)~any(l.executores)
01_liberacao~09~where l.projeto = p_projeto and l.revogado_em is null and l.expira_em > now() and (l.modulo is null~where l.projeto = p_projeto and l.revogado_em is null and (l.modulo is null
01_liberacao~10~ and m.estado = 'ativa' where x.tarefa~ where x.tarefa
01_liberacao~10~where x.tarefa = p_tarefa and x.protocolo = p_protocolo)~where x.tarefa = p_tarefa)
01_liberacao~11~ or not exists (select 1 from pg_trigger g where~ or false and not exists (select 1 from pg_trigger g where
01_liberacao~11~when l is not null and not l->'executores' ? ex then~when false then
01_liberacao~11~a.id = l->>'auditor' and e.ativo and (e.expira_em is null or e.expira_em > now()) and pj~a.id = l->>'auditor' and pj
01_liberacao~11~when l is null then fe when not l->'conversas' ? cv then~when l is null then fe when false then
01_liberacao~11~when pj <> cv and coalesce(position('pts_hml.d4_vinculo_missao(' in canal), 0) = 0 then~when false then
01_liberacao~11~where e.id = 'solutions-estudio' and e.ativo and pj = any(e.projetos)~where e.id = 'solutions-estudio' and pj = any(e.projetos)
01_liberacao~14~raise exception 'PARAR: as peças~raise notice 'as peças
01_liberacao~15~ and l.revogado_em is null for share;~;
01_liberacao~17~ or (e.pode_humano and e.ativo)~
01_liberacao~17~    when l is not null and not exists (select 1 from pts_hml.emissores e where e.pode_humano~    when false and not exists (select 1 from pts_hml.emissores e where e.pode_humano
01_liberacao~18~where not e.id = any(precisa) and exists~where not vivo and exists
01_liberacao~18~where x.liberacao = l.id and t.estado not in ('publicada', 'rejeitada', 'cancelada')))))~where false))))
01_liberacao~19~  perform pg_advisory_xact_lock(hashtext('pts_hml:missao:'~  perform (hashtext('pts_hml:missao:'
01_liberacao~20~then 'módulo: só minúsculas~and false then 'módulo: só minúsculas
02_encaixe_criacao~05~    if lib ? 'motivo' then return~    if false then return
02_encaixe_criacao~06~coalesce(lib#>>'{liberacao,codigo}', case~coalesce(null, case
02_encaixe_criacao~06~ or exists (select 1 from pts_hml.liberacao_tarefas lt where lt.tarefa = tt.id))$b$~)$b$
02_encaixe_criacao~07~coalesce(lib#>>'{liberacao,dados}' = 'reais', false)~false
02_encaixe_criacao~07~pts_hml.d4_descricao(p->>'descricao', lib)~left(coalesce(p->>'descricao',''),8000)
02_encaixe_criacao~02~regexp_replace(array_to_string(pts_hml.d4_projetos(),', '),', ([^,]+)$',' e \1')~array_to_string(pts_hml.d4_projetos(),', ')
01_liberacao~24~ and not pts_hml.d4_tentativa_encerrada(t.id)~
01_liberacao~24~     and not exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa~     and true or false and not exists (select 1 from pts_hml.ordens o where o.tarefa = p_tarefa
02_encaixe_criacao~08~      or exists (select 1 from pts_hml.liberacao_tarefas x join~      or false and exists (select 1 from pts_hml.liberacao_tarefas x join
02_encaixe_criacao~14~if h <> base then~if false then
03_encaixe_vinculo~10~ and not pts_hml.d4_vinculo_missao(pd.protocolo, pj.id)~ and pj.projeto <> 'mr'
01_liberacao~13~ and p_projeto not in ('teste', 'sol', 'iap') and p_agente = any(pts_hml.d4_executores(p_projeto)))~)
01_liberacao~13~select p_agente = l.auditor or (pts_hml.e_auditor~select (pts_hml.e_auditor
01_liberacao~13~ and not p_agente = any(l.executores)) from~) from
01_liberacao~11~ or not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.registrar_evento~ or false and not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.registrar_evento
01_liberacao~11~    or not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.criar_tarefa~    or false and not exists (select 1 from pg_proc f where f.oid = to_regprocedure('pts_hml.criar_tarefa
04_encaixe_auditor~13~pts_hml.d4_r09_recusa(v_exec, v_proj)~pts_hml.e_auditor(v_exec)
01_liberacao~17~ or e.id in (select g.emissor from pts_hml.agentes g where g.id = 'revisor-auto')~
01_liberacao~21~    when l is not null and not exists (select 1 from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor where a.id = 'revisor-auto'~    when false and not exists (select 1 from pts_hml.agentes a join pts_hml.emissores e on e.id = a.emissor where a.id = 'revisor-auto'
01_liberacao~21~and s.ativo and new.projeto = any(s.projetos)) then raise~and s.ativo) then raise
01_liberacao~22~and not exists (select 1 from pts_hml.liberacao_tarefas x where x.tarefa = t.id)) $f$~and false) $f$
04_encaixe_auditor~22~if not humano and pts_hml~if pts_hml
01_liberacao~23~ if i is null or i->>'executor' is distinct from p_executor or position(~ if i is not null and position(
01_liberacao~23~ or i->>'executor' is distinct from p_executor~
01_liberacao~23~ or position(E'\n\nOBJETIVO DA ETAPA: ' || (e->>'objetivo') || E'\n\n' in p_descricao) = 0 then~ then
01_liberacao~23~ and x.protocolo = m.protocolo and x.finalidade~ and x.finalidade
01_liberacao~23~ and x.estado = 'registrada' and x.tarefa is null~ and x.tarefa is null
01_liberacao~23~ and x.objetivo like 'MISSÃO ' || m.codigo || ', etapa ' || c[3] || ' de %'~
01_liberacao~07~when p->>'dados' = 'reais' and not pts_hml.d4_internos(ex || (p->>'auditor') || 'revisor-auto'::text) then~when p->>'dados' = 'reais' and not pts_hml.d4_internos(ex) then
01_liberacao~07~ and not pts_hml.d4_internos(new.executores || new.auditor || 'revisor-auto'::text) then raise~ and false then raise
volta~14~if exists (select 1 from pts_hml.liberacoes where revogado_em is null) or exists~if exists
volta~08~ or exists (select 1 from pts_hml.liberacoes l where pts_hml.d4_tarefa_viva(l.projeto)) then~ then
volta~14~    execute r.definicao;~
volta~14~if not exists (select 1 from pts_hml.liberacoes) then drop~if true then drop
01_liberacao~25~if not l->'executores' ? p_executor or e->>'executor'~if l->'executores'->>0 <> p_executor or e->>'executor'
01_liberacao~25~when l is not null and not l->'executores' ? ex then~when l is not null and l->'executores'->>0 <> ex then
01_liberacao~25~select p_agente = l.auditor or (pts_hml~select p_agente = l.auditor or p_agente = any(l.executores) or (pts_hml
01_liberacao~26~from pts_hml.liberacao_tarefas x join pts_hml.liberacoes l on l.id = x.liberacao where x.tarefa = p_tarefa $f$~from pts_hml.liberacao_tarefas x join pts_hml.liberacoes l on l.projeto = 'mr' and l.revogado_em is null where x.tarefa = p_tarefa $f$
01_liberacao~26~when exists (select 1 from unnest(ex) a where a = p->>'auditor' or~when exists (select 1 from unnest(ex) a where cardinality(ex) = 1 and a = p->>'auditor' or cardinality(ex) = 1 and
L
# PARTE=1/2 ou 2/2 divide a lista em duas execuções ao mesmo tempo
um() { i=$1; l=$(awk -v n="$i" "NR==n" "$J/lista"); D=$J/$i; cp -r "$AQ/sql" "$D"; IFS='~' read -r a t de para <<< "$l"
  if [ "$i" != 0 ]; then node -e 'const fs=require("fs"),[f,d,p]=process.argv.slice(1);let s=fs.readFileSync(f,"utf8");const k=s.split(d).length-1;if(k!==1){console.log(k);process.exit(3)}fs.writeFileSync(f,s.replace(d,()=>p))' "$D/$a.sql" "$de" "$para" > "$D/k" || { echo "INVÁLIDO $i $a: o trecho casou $(cat "$D/k") vez(es) · ${de:0:60}"; return; }; else t=; fi
  createdb -T d1l "m$i"; for f in 01_liberacao 02_encaixe_criacao 03_encaixe_vinculo 04_encaixe_auditor; do psql -X -q -v ON_ERROR_STOP=1 -d "m$i" -f "$D/$f.sql" > "$D/log" 2>&1 || { echo "INVÁLIDO $i $a: não instala · $(grep -m1 ERROR "$D/log")"; return; }; done
  if SQL=$D BASE=m$i node --test ${t:+--test-name-pattern="^P-$t"} "$AQ/testes/portas.test.mjs" > "$D/log" 2>&1; then [ "$i" = 0 ] && echo "ok 0 controle sem defeito passa" || echo "ESCAPOU $i $a P-$t · ${de:0:70}"; else [ "$i" = 0 ] && echo "FALHOU o controle" || echo "pego $i $a P-$t · ${de:0:70}"; fi; }
export -f um; export J; N=$(wc -l < "$J/lista"); seq 0 "$N" | awk -v p="${PARTE:-1/1}" -v so=",${SO:-}," 'BEGIN{split(p,a,"/")} $1%a[2]==a[1]-1 && (so==",," || index(so, "," $1 ","))' | xargs -P 4 -I{} bash -c 'um {}' | sort -k2n > "$J/saida"; cat "$J/saida"; echo "defeitos pegos: $(grep -c '^pego' "$J/saida") de $(seq 1 "$N" | awk -v p="${PARTE:-1/1}" 'BEGIN{split(p,a,"/")} $1%a[2]==a[1]-1' | wc -l)"
