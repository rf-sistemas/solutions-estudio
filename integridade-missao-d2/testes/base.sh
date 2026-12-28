#!/bin/bash
# LABORATÓRIO (PostgreSQL 16 descartável, só socket local; sem rede, sem repositório privado). Bancada pública do D2 (integracao-d2/laboratorio/base.sh: Central, PTS, canal do D3, nativa, retorno, janelas e a integração do D2 instalada)
# + classificação (enc_neutro.sql) + MATERIAL/1 (4584f83, DESLIGADO) + a missão SUBSTITUTA (substituto.sql) + a _missao_etapa real.
# Moldes: im_antes (com tudo isso, sem o pacote) · im (pacote instalado, DESLIGADO).
# Função: v21 pública (8a165ac) → âncoras da v28 (como-v28.mjs) → encaixe do D2 (o de integracao-d2, com a tabela de trocas intacta) → encaixe deste pacote.
IT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export IP=$(cd "$IT/.." && pwd); IR=$(git -C "$IT" rev-parse --show-toplevel); V21=8a165acf788677416eda75256d35f75d66584540 MAT=4584f834e6bed981e0af7d5d04a39f2660f20748
for c in $V21 $MAT; do git -C "$IR" cat-file -e $c^{commit} 2>/dev/null || { echo "FALTA o commit $c: git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }; done
source "$IR/integracao-d2/laboratorio/base.sh"; set +e
mkdir "$LD/im" "$LD/v21" "$LD/enc"; cp "${SQLIM:-$IP/sql}"/*.sql "$IT/substituto.sql" "$LD/im/"; git -C "$IR" show $MAT:material-d4/sql/material.sql > "$LD/im/material.sql"; cp "$IR/joana-classificacao/sql/enc_neutro.sql" "$LD/im/"
node -e 'const s=require("fs").readFileSync(process.argv[1],"utf8");process.stdout.write(s.slice(0,s.indexOf("$function$;")+11)+"\n")' "$IR/integracao-d2/testes/hml-tarde.sql" > "$LD/im/etapa.sql"
# para ligar o D2 de verdade (IM-24): os mesmos arquivos e a mesma delegação fictícia da bancada dele
for f in ligar desligar conferir; do cp "$IR/integracao-d2/sql/$f.sql" "$X/d2_$f.sql"; done
node -e 'const f=process.argv[1],fs=require("fs");let s=fs.readFileSync(f,"utf8");const n=s.replace(/(delegacoes:[\s\S]{0,300}?para: ?\[)/, "$1\"desenvolvedor-2\", ");if(n===s){console.error("FALHA: delegação da bancada");process.exit(1)}fs.writeFileSync(f,n)' "$X/apoio.mjs" || exit 1
git -C "$IR" archive $V21 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$LD/v21"; export VF0=$LD/v21/continuidade-d4/evidencias/funcao-v21; node "$IT/como-v28.mjs" "$VF0" || exit 1
# o encaixe do D2 só aceita a função privada (base.SHA256SUMS). Cópia de laboratório: aceita esta base e duas trocas casam 1 vez, não 2 (a v21 tem uma ocorrência a menos). O resto é o arquivo dele, byte a byte
cp "$IR"/integracao-d2/funcao/{destino.mjs,encaixar.mjs} "$LD/enc/"
node -e 'const fs=require("fs"),c=require("crypto"),p=require("path"),[,f,v]=process.argv;let s=fs.readFileSync(f,"utf8");const t=(a,b)=>{if(s.split(a).length!==2){console.error("FALHA: encaixar.mjs do D2 mudou: "+a);process.exit(1)}s=s.replace(a,()=>b)};
t("await continuar(r.item.id, r.item.executor)\", 2]","await continuar(r.item.id, r.item.executor)\", 1]");t("sha256: await sha(original) }\", 2]","sha256: await sha(original) }\", 1]");fs.writeFileSync(f,s);
fs.writeFileSync(p.join(p.dirname(f),"base.SHA256SUMS"),"# conjunto: v21-laboratorio\n"+fs.readdirSync(v).map((x)=>c.createHash("sha256").update(fs.readFileSync(p.join(v,x))).digest("hex")+"  "+x).join("\n")+"\n")' "$LD/enc/encaixar.mjs" "$VF0" || exit 1
VF=$LD/fn-d2; node "$LD/enc/encaixar.mjs" "$VF0" "$VF" > "$LD/enc.log" 2>&1 && node "${FNIM:-$IP/funcao}/encaixar.mjs" "$VF" "$LD/fn-im" >> "$LD/enc.log" 2>&1 || { cat "$LD/enc.log"; exit 1; }
chmod -R a+rX "$LD" "$X"
aim() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$LD/im/$2" > "$LD/ap.log" 2>&1 || { echo "FALHA $1 $2: $(grep -m2 -E 'ERROR|FATAL' "$LD/ap.log")"; exit 1; }; }
$PSQL -q -c "create database im_antes template lab"; for f in enc_neutro material substituto etapa; do aim im_antes $f.sql; done
$PSQL -q -c "create database im template im_antes"; aim im instalar.sql
export IT LD X AQ2="$IR/integracao-d2/testes" MOLDE_D2=im JRT="$LD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" FUNCAO="file://$LD/fn-im/" FUNCAO_RN="file://$LD/fn-im/" VF
