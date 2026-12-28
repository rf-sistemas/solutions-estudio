#!/bin/bash
# Defeitos plantados: cada um tem de ser pego pelo teste indicado (e o controle, sem defeito, tem de passar). bash testes/defeitos.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; J=$X/j; mkdir -p "$J"
# arquivo ~ teste ~ trecho ~ troca
cat > "$J/lista" <<'L'
01_d4_pode~02~where v = 'desenvolvedor-3')~where true) || array['desenvolvedor-3']
01_d4_pode~06~where v = 'desenvolvedor-3')~where true)
01_d4_pode~04~ and pts_hml.projeto_hml(v) and card~ and card
01_d4_pode~10~ = any(pts_hml.d4_portas_lista('vinculos')) and~ is not null and
01_d4_pode~04~ and p_projeto = any(pts_hml.d4_projetos())), false)~), false)
01_d4_pode~10~ and m.estado = 'ativa'~
01_d4_pode~10~ and m.solicitante = pd.solicitante~
01_d4_pode~10~    and m.solicitante::text = (select c.valor #>> '{}' from joana_memoria.config c where c.chave = 'renato_uid')~
01_d4_pode~10~    and to_jsonb(m)->>'projeto_alvo' = t.projeto and t.emissor~    and t.emissor
01_d4_pode~10~like 'Missão ' || m.codigo ||~like 'Missão %' ||
01_d4_pode~10~ m.protocolo = pd.protocolo and~
01_d4_pode~01~'a Central não aceita ' || left(ex, 40) || ' como executor'~null
01_d4_pode~07~ and coalesce(position('pts_hml.d4_executores()' in criar), 0) = 0 then~ and false then
01_d4_pode~07~ and coalesce(position('pts_hml.d4_projetos()' in criar), 0) = 0 then~ and false then
01_d4_pode~07~ and coalesce(position('pts_hml.d4_vinculo_missao(' in canal), 0) = 0 then~ and false then
01_d4_pode~07~where e.id = 'solutions-estudio' and e.ativo and pj = any(e.projetos)~where e.id = 'solutions-estudio' and pj = any(e.projetos)
01_d4_pode~07~where e.id = 'solutions-estudio' and e.ativo and pj = any(e.projetos)~where e.id = 'solutions-estudio' and e.ativo
01_d4_pode~07~when not em.ativo or em.expira_em <= now()~when em.expira_em <= now()
01_d4_pode~07~when not em.ativo or em.expira_em <= now()~when not em.ativo
01_d4_pode~07~when not pj = any(em.projetos)~when false
01_d4_pode~06~m3 := case when ex is null then 'executor não informado'~m3 := case when ex is null then null
01_d4_pode~05~revoke all on function pts_hml.d4_portas_lista(text), ~revoke all on function 
01_d4_pode~14~raise exception 'PARAR: as peças~raise notice 'as peças
02_encaixe_criacao~08~when 'mr' then 'CPE' else~else
02_encaixe_criacao~08~$b$tt.projeto = any(pts_hml.d4_projetos())$b$~$b$tt.projeto in ('teste','sol')$b$
02_encaixe_criacao~11~array['rf-sistemas/contas-por-empresa']~array['rf-sistemas/solutions-estudio']
02_encaixe_criacao~02~regexp_replace(array_to_string(pts_hml.d4_projetos(),', '),', ([^,]+)$',' e \1')~array_to_string(pts_hml.d4_projetos(),', ')
02_encaixe_criacao~14~if h <> base then~if false then
03_encaixe_vinculo~10~ and not pts_hml.d4_vinculo_missao(pd.protocolo, pj.id)~ and not pts_hml.d4_vinculo_aceito(pd.projeto, pj.projeto)
03_encaixe_vinculo~10~ is distinct from pd.projeto and not pts_hml.~ is null and not pts_hml.
abrir_porta4~08~('solutions-estudio', 'dev1-claude', 'd3-hml') and not~('solutions-estudio', 'dev1-claude') and not
abrir_porta4~04~ and not 'mr' = any(projetos)~
abrir_porta3~12~insert into~update pts_hml.config set valor = '["auditoria"]' where chave = 'agentes_auditores'; insert into
fechar_porta4~13~  if v is null then~  if true then
fechar_porta4~04~valor - 'mr' where~valor where
fechar_porta6~04~valor - 'vinculos'~valor
volta~14~raise exception 'PARAR: há porta~raise notice 'há porta
volta~14~    execute r.definicao;~
L
um() { i=$1; l=$(awk -v n="$i" "NR==n" "$J/lista"); D=$J/$i; cp -r "$AQ/sql" "$D"; IFS='~' read -r a t de para <<< "$l"
  if [ "$i" != 0 ]; then node -e 'const fs=require("fs"),[f,d,p]=process.argv.slice(1);let s=fs.readFileSync(f,"utf8");const k=s.split(d).length-1;if(k!==1){console.log(k);process.exit(3)}fs.writeFileSync(f,s.replace(d,()=>p))' "$D/$a.sql" "$de" "$para" > "$D/k" || { echo "INVÁLIDO $i $a: o trecho casou $(cat "$D/k") vez(es) · ${de:0:60}"; return; }; else t=; fi
  createdb -T d1 "m$i"; for f in 01_d4_pode 02_encaixe_criacao 03_encaixe_vinculo; do psql -X -q -v ON_ERROR_STOP=1 -d "m$i" -f "$D/$f.sql" > "$D/log" 2>&1 || { echo "INVÁLIDO $i: não instala · $(grep -m1 ERROR "$D/log")"; return; }; done
  if SQL=$D BASE=m$i node --test ${t:+--test-name-pattern="^P-$t"} "$AQ/testes/portas.test.mjs" > "$D/log" 2>&1; then [ "$i" = 0 ] && echo "ok 0 controle sem defeito passa" || echo "ESCAPOU $i $a P-$t · ${de:0:70}"; else [ "$i" = 0 ] && echo "FALHOU o controle" || echo "pego $i $a P-$t · ${de:0:70}"; fi; }
export -f um; export J; N=$(wc -l < "$J/lista"); seq 0 "$N" | xargs -P 4 -I{} bash -c 'um {}' | sort -k2n > "$J/saida"; cat "$J/saida"; echo "defeitos pegos: $(grep -c '^pego' "$J/saida") de $N"
