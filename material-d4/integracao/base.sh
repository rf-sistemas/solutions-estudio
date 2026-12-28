#!/bin/bash
# LABORATÓRIO (PostgreSQL 16 descartável, só socket local; sem rede, sem repositório privado). Bancada pública do D2 (integracao-d2/laboratorio/base.sh) com o MATERIAL/1 por cima.
# Bancos-molde: lab (pós-D2, sem o material) · m_d2 (pós-D2 com o MATERIAL/1, DESLIGADO). O D2 é LIGADO em cada banco de teste, como no HML pós-ativação.
# Diferenças para a bancada do D4 (testes/base.sh), que precisa do solutions-tests:
#  1. função da Joana Nativa: a v21 que está no histórico (8a165ac), com o encaixe do D2; a missão autônoma (v24) não existe aqui;
#  2. limites.mjs (limite da Edge no canal do D3): substituto que só confere o tamanho da nota. O real é prova do D3.
IQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export MP=$(cd "$IQ/.." && pwd); IR=$(git -C "$IQ" rev-parse --show-toplevel); V21=8a165acf788677416eda75256d35f75d66584540
git -C "$IR" cat-file -e $V21^{commit} 2>/dev/null || { echo "FALTA o commit $V21: git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }
source "$IR/integracao-d2/laboratorio/base.sh"; set +e
for f in d2_integracao d2_integracao_volta ligar desligar conferir; do cp "$IR/integracao-d2/sql/$f.sql" "$X/d2_$f.sql"; done
cp "${SQLMT:-$MP/sql/material.sql}" "$X/d2_material.sql"; cp "$MP/sql/material_volta.sql" "$X/d2_material_volta.sql"; cp "$MP/sql/modo.sql" "$X/d2_modo.sql"; cp "$IQ/conferir.sql" "$X/d2_material_conferir.sql"; cp "$IR/joana-classificacao/sql/enc_neutro.sql" "$X/d2_enc_neutro.sql"
# a delegação fictícia passa a listar o D2 (igual a integracao-d2/testes/base.sh)
node -e 'const f=process.argv[1],fs=require("fs");let s=fs.readFileSync(f,"utf8");const n=s.replace(/(delegacoes:[\s\S]{0,300}?para: ?\[)/, "$1\"desenvolvedor-2\", ");if(n===s){console.error("FALHA: delegação da bancada");process.exit(1)}fs.writeFileSync(f,n)' "$X/apoio.mjs" || exit 1
echo 'export { d3 as parD3, h as hashD3, u as u64D3 };' >> "$X/apoio.mjs"
echo 'export const MAX_CORPO = Infinity, classificarRota = (metodo, rota) => ({ metodo, rota }), conferirCorpo = (r, c) => (String(c?.evento?.texto ?? "").length > 4000 ? { erro: "nota acima de 4000" } : {});' > "$X/limites.mjs"
# função v21 + encaixe do D2 (cópia de laboratório do encaixar.mjs: sem a conferência da base v23 e sem as trocas da missão, que a v21 não tem)
mkdir "$LD/v21" "$LD/enc"; git -C "$IR" archive $V21 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$LD/v21"; cp "$IR"/integracao-d2/funcao/{destino.mjs,encaixar.mjs} "$LD/enc/"; VF=$LD/v21/continuidade-d4/evidencias/funcao-v21
node -e 'const fs=require("fs"),c=require("crypto"),p=require("path"),[,f,v]=process.argv;let s=fs.readFileSync(f,"utf8");const t=(a,b)=>{if(s.split(a).length!==2){console.error("FALHA: encaixar.mjs mudou: "+a);process.exit(1)}s=s.replace(a,()=>b)};
t("await continuar(r.item.id, r.item.executor)\", 2]","await continuar(r.item.id, r.item.executor)\", 1]");t("sha256: await sha(original) }\", 2]","sha256: await sha(original) }\", 1]");t("for (const [a, b, n] of l) {","for (const [a, b, n] of l.filter(([a]) => !/ehMissao/.test(a))) {");fs.writeFileSync(f,s);
fs.writeFileSync(p.join(p.dirname(f),"base.SHA256SUMS"),"# conjunto: v21-laboratorio\n"+fs.readdirSync(v).map((x)=>c.createHash("sha256").update(fs.readFileSync(p.join(v,x))).digest("hex")+"  "+x).join("\n")+"\n")' "$LD/enc/encaixar.mjs" "$VF" || exit 1
node "$LD/enc/encaixar.mjs" "$VF" "$LD/fn-d2" > "$LD/enc.log" 2>&1 || { cat "$LD/enc.log"; exit 1; }
chmod -R a+rX "$X" "$LD"
$PSQL -q -c "create database m_d2 template lab"; $PSQL -d m_d2 -q -v ON_ERROR_STOP=1 -f "$X/d2_material.sql" > "$LD/ap.log" 2>&1 || { echo "FALHA ao instalar em m_d2: $(grep -m1 ERROR "$LD/ap.log")"; exit 1; }
export IQ LD X MT="$MP/testes" TOOL="${TOOLMT:-$MP/ferramenta/material.mjs}" LADO=d2 MOLDE=m_d2 MOLDE_D2=lab AQ2="$IR/integracao-d2/testes" JRT="$LD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" FUNCAO="file://$LD/fn-d2/" FUNCAO_RN="file://$LD/fn-d2/"
