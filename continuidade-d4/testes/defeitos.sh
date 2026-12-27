#!/bin/bash
# Defeitos plantados: cada um tem de ser pego pelo teste indicado. Tudo numa bancada só
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; n=0; J=$X/j; mkdir -p "$J"
# tipo ~ teste ~ trecho ~ troca
cat > "$J/lista" <<'L'
js~01~+ "\n\n" + textoContinuidade(cont)~
js~03~...(cont.projetos || [])~
js~12~? dep.rpc(fn, { op, p: { ...q, consulta: cont.anterior } }).catch(() => null) : null~? null : null
js~10~while (n && !MARCA.startsWith(guarda.slice(-n))) n--;~n = 0;
js~10~s.visivel.trim().length < 3~false
js~06~&& !INCERTA.test(p)~
js~06~&& !COMANDO.test(p)~
js~13~try { return await f(); } catch { return await f(); }~return await f();
js~13~else aviso = "Memória: não consegui registrar agora a proposta desta mensagem; ela NÃO está na memória.";~
js~08~|| !c.titular~
sql~03~s.situacao = 'ativa' and s.escopo not in~s.situacao <> 'x' and s.escopo not in
sql~04~  if ja is not null then return~  if false then return
sql~04~cardinality(m.nl) >= 2 and m.i~false and m.i
sql~04~      select s.id into n from joana_memoria._cont_parecida(txt) s where s.igual;~
sql~05~and m.g = joana_memoria._cont_nega(m.texto)~
sql~05~>= 0.8 and m.g~>= 0.2 and m.g
sql~05~m.i = cardinality(m.nl) and m.i /~m.i /
sql~07~or position(_norm(tre) in _norm(regexp_replace(ev.texto, '\s+', ' ', 'g'))) = 0~
sql~07~then txt := tre; end if;~then null; end if;
sql~07~then fora := fora || jsonb_build_object('motivo', 'dado_sensivel'); continue;~then null;
sql~08~or pd.solicitante::text <> titular~
sql~14~from public, anon, authenticated', f.s)~from anon', f.s)
sql~03~where d.origem = 'joana' and~where false and
sql~16~where y.soma <= 6000~where true
sql~16~when f.autor = 'joana' then 220 else 420 end~when f.autor = 'joana' then 9999 else 9999 end
L
cat > "$J/p.mjs" <<'P'
import fs from "node:fs"; const [de, para, i] = process.argv.slice(2), l = fs.readFileSync(process.env.J + "/lista", "utf8").split("\n")[i].split("~"), t = fs.readFileSync(de, "utf8"); if (t.split(l[2]).length < 2) { console.error("ÂNCORA AUSENTE " + l[2]); process.exit(1); } fs.writeFileSync(para, t.replace(l[2], () => l[3] || ""));
P
export J; um() { local i=$1 tipo=$2 t=$3 F=$FUNCAO M=cj; if [ $tipo = js ]; then cp -r "$BX/f-cont" "$J/f$i"; node "$J/p.mjs" "$CD/funcao/continuidade.mjs" "$J/f$i/continuidade.mjs" $i || { echo "ERRO $i"; return; }; F=file://$J/f$i/
  else node "$J/p.mjs" "$CD/sql/continuidade.sql" "$J/s$i.sql" $i || { echo "ERRO $i"; return; }; chmod -R a+rX "$X"; M=cjm$i; $PSQL -q -c "create database $M template cj0" && $PSQL -1 -d $M -q -v ON_ERROR_STOP=1 -f "$J/s$i.sql" > /dev/null && $PSQL -q -d $M -f "$X/cont/ligar.sql" || { echo "ERRO $i instalação"; return; }; fi
  FUNCAO=$F MOLDE_CJ=$M node --test --experimental-strip-types --no-warnings --test-name-pattern="^CJ-$t" "$CQ/continuidade.test.mjs" > "$J/o$i" 2>&1 && echo "ESCAPOU $((i+1)) (CJ-$t)" || { grep -qE "AssertionError|duplicate key" "$J/o$i" && echo "pego $((i+1)) (CJ-$t)" || { echo "ERRO $((i+1)) (CJ-$t)"; grep -m3 -iE "error" "$J/o$i"; }; }; }
i=0; while IFS='~' read -r tipo t _; do if [ $tipo = js ]; then um $i $tipo $t & else um $i $tipo $t & sleep 0.3; fi; i=$((i+1)); [ $((i % 4)) = 0 ] && wait; done < "$J/lista"; wait
