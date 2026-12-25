#!/bin/bash
# D7 · contraprova: cada defeito é posto numa CÓPIA e o teste indicado tem de reprovar. Uso: DENO=... bash adaptadores-d4-d8/testes/mutacoes.sh
source "$(dirname "$0")/base.sh"; set +e
cat > "$TMP/mut.txt" <<'M'
a pts-hml aceita o emissor do corpo|AD-03|E|execucao-ordens.ts|{ ...x.p, emissor }|{ ...x.p, emissor: corpo.emissor ?? emissor }
a rota nova não confere o selo|AD-03|E|index.ts|const r0 = await exigirSelo(); if (r0) return await fim(r0);\n      const r = await executarOrdem|const r = await executarOrdem
o erro cru do banco sai para o agente|AD-12|E|execucao-ordens.ts|"acionamento de D4 a D8 indisponível: repita o mesmo pedido"|String(error.message)
a ponte usa a sessão do Actions, como a ação fase|AD-02|C|execucao-core.mjs|codigo: p.codigo, sessao: p.sessao }|codigo: p.codigo, sessao: "execucao-do-actions" }
a ponte recebe sem conferir a assinatura|AD-09|C|execucao-core.mjs|if (!v.ok) return|if (false) return
a ponte não confere a linha ENTREGA|AD-07|C|execucao-core.mjs|p.acao === "concluir" && o?.ord?.tipo === "executar"|false
a ponte libera as ações antigas para D4 a D8|AD-11|C|executar.mjs|ehD4aD8(c.agente) && !LIBERADAS.includes(p.acao)|false
o cliente manda outro pedido ao repetir|AD-04|C|central.mjs|abrir(marca) ?? novo()|novo()
o cliente não para quando perde a ordem|AD-05|C|central.mjs|[403, 404, 409, 410, 423].includes(r.status)|[403, 404, 410, 423].includes(r.status)
o cliente trata queda do banco como erro final|AD-12|C|central.mjs|r.status === 429 \|\| r.status >= 500|r.status === 429
a sessão vai em claro no pedido da chave|AD-14|C|central.mjs|{ acao: "chave_pedido" }|{ acao: "chave_pedido", sessao: SESSAO }
o cliente monta a entrega sem ver o ramo no GitHub|AD-07|C|central.mjs|if (!/^[0-9a-f]{40}$/.test(commit)) sair|if (!commit) commit = "a".repeat(40); if (false) sair
M
um() { local i=$1 l nome teste onde arq d; l=$(sed -n "${i}p" "$TMP/mut.txt"); d=$TMP/m$i; cp -r "$D7_CODIGO" "$d-c"; cp -r "$D7_EDGE" "$d-e"
  python3 - "$l" "$d" <<'P' || { echo "✖ mutação $i não entrou"; return; }
import re,sys,pathlib
nome,teste,onde,arq,a,b=[x.replace('\0','|') for x in sys.argv[1].replace('\\|','\0').split('|')]
f=pathlib.Path(sys.argv[2]+('-c/ponte/v2/' if onde=='C' else '-e/supabase/functions/pts-hml/')+arq); t=f.read_text(); a=a.replace('\\n','\n')
assert t.count(a)==1,(nome,t.count(a)); f.write_text(t.replace(a,b))
P
  nome=${l%%|*}; teste=$(cut -d'|' -f2 <<<"$l"); D7_CODIGO=$d-c D7_EDGE=$d-e node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$teste" $D7/testes/adaptadores.test.mjs > "$d.txt" 2>&1
  if grep -q "^✖ $teste" "$d.txt"; then echo "✔ reprovado por $teste: $nome"; else echo "✖ PASSOU em $teste: $nome"; fi; }
[ -z "${SO:-}" ] || { grep -E "$SO" "$TMP/mut.txt" > "$TMP/x" && mv "$TMP/x" "$TMP/mut.txt"; }
n=$(wc -l < "$TMP/mut.txt"); for i in $(seq 1 $n); do um $i > "$TMP/mr$i" & [ $(jobs -rp | wc -l) -ge ${PARTES:-4} ] && wait -n; done; wait; cat "$TMP"/mr* | sort; echo "defeitos reprovados: $(cat "$TMP"/mr* | grep -c '^✔') de $n"; [ "$(cat "$TMP"/mr* | grep -c '^✔')" = "$n" ]
