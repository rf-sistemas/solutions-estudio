#!/bin/bash
# Defeitos plantados no painel (histórico e leituras): cada um tem de ser pego pelo teste indicado, em Chromium real. bash testes/joana-rapida/mutacoes-envio.sh
D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); R=$(git -C "$D" rev-parse --show-toplevel); export D T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
python3 -I - "$R" "$T" > "$T/lista" <<'P'
import sys,os
R,T=sys.argv[1:]; H="paineis/estudio-joana-historico.js"; J="paineis/estudio-joana-rapida.js"
M=[("não busca o seq ao confirmar o envio",H,[("ordenar(); verificar(); conferirEnvios();","ordenar(); verificar();")],"HE-01"),
("bolha enviada nesta tela não muda de lugar",H,[("      const r = recibo(el);","      if (el.textoEnviado != null) return; const r = recibo(el);")],"HE-07"),
("recibo fica para trás quando a mensagem muda de lugar",H,[("certa[i - 1]).after(el); if (r) el.after(r); }","certa[i - 1]).after(el); }")],"HE-07"),
("sem nova tentativa quando a projeção atrasa",H,[("if (tentativa < ESPERAS.length) setTimeout(() => lerEnvio(tentativa + 1), ESPERAS[tentativa]);","if (false) ;")],"HE-02"),
("troca de projeto ou conta não é conferida (as duas proteções)",H,[('dela = () => ger === geracao && pessoa() + "|" + projeto() === dono;',"dela = () => true;"),("      if (de !== dono) return novos;\n","")],"HE-04"),
("cada leitura pede a conversa inteira",J,[("let ev = await pedir(ja.reduce((m, e) => Math.max(m, inteiro(e)), 0));","let ev = await pedir(0);")],"HE-05"),
("novidade não relê o que já estava lido",J,[("return ja.slice(); ev = await pedir(0); }","return ja.slice(); }")],"HE-08")]
for i,(t,f,trocas,q) in enumerate(M):
    d=f"{T}/m{i}"; os.makedirs(d)
    for x in os.listdir(R):
        if x not in (".git","paineis"): os.symlink(f"{R}/{x}",f"{d}/{x}")
    os.makedirs(d+"/paineis")
    for x in os.listdir(R+"/paineis"):
        if f"paineis/{x}"!=f: os.symlink(f"{R}/paineis/{x}",f"{d}/paineis/{x}")
    s=open(f"{R}/{f}").read()
    for a,b in trocas: assert s.count(a)==1,(t,a,s.count(a)); s=s.replace(a,b)
    open(f"{d}/{f}","w").write(s); print(f"{i}|{t}|{q}")
P
[ -s "$T/lista" ] || exit 1
um() { IFS='|' read -r i n t <<< "$1"; RAIZ_SOL="$T/m$i" timeout 80 node --test --test-reporter=spec --test-name-pattern="^$t" "$D/historico-envio.test.mjs" > "$T/o$i" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ $t" "$T/o$i" && echo "✔ $n: pego por $t" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'um "$1"' _ {} < "$T/lista" | sort -k2 | tee "$T/res"; echo "defeitos: $(grep -c '^✔' "$T/res") pegos, $(grep -cE '^(✖|[?])' "$T/res") não pegos"; ! grep -qE '^(✖|[?])' "$T/res"
