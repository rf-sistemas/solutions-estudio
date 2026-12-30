#!/bin/bash
# Laboratório: a ponte (executar.mjs) e o agente (agente.mjs) REAIS do main, num git local e com um servidor HTTP fictício. Chaves fictícias criadas na hora. Nada sai da máquina.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RG=$(git -C "$AQUI" rev-parse --show-toplevel); X=$(mktemp -d); trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$X"' EXIT
export TMPDIR="$X/tmp"; mkdir "$TMPDIR"; G="git -c user.name=lab -c user.email=lab@invalid"
git init -q --bare "$X/o.git"; git init -q -b main "$X/c"; git -C "$RG" archive origin/main ponte/v2 custodia | tar -x -C "$X/c"
node -e 'const c=require("crypto"),fs=require("fs"),[,x]=process.argv,p=(t)=>{const k=c.generateKeyPairSync(t);return{pub:k.publicKey.export({type:"spki",format:"pem"}),priv:k.privateKey.export({type:"pkcs8",format:"pem"})}},a=p("ed25519"),z=p("x25519");
fs.writeFileSync(x+"/c/ponte/v2/chaves/dev1-rotina.json",JSON.stringify({agente:"dev1-claude",identidade:"dev1-rotina",assinatura_ed25519:a.pub,cifra_x25519:z.pub,segredos:"PTS_DEV1",pedido_cifrado_obrigatorio:true,ativa:true}));fs.writeFileSync(x+"/a",a.priv);fs.writeFileSync(x+"/z",z.priv)' "$X"
(cd "$X/c"; git add -A; $G commit -qm m; git remote add origin "$X/o.git"; git push -q origin main; git checkout -q --orphan ponte-agentes; git rm -rqf .; mkdir -p ponte/pedidos; touch ponte/pedidos/.k; git add -A; $G commit -qm p; git push -q origin ponte-agentes; git checkout -q main; git clone -q "$X/o.git" "$X/ponte" -b ponte-agentes)
node -e 'require("http").createServer((q,s)=>{const ok=q.headers.authorization==="Bearer novo";require("fs").appendFileSync(process.argv[1]+"/log",q.method+" "+q.url+"\n");s.writeHead(ok?200:401);s.end(JSON.stringify({id:"x",envelope:"CONTEUDO-DA-TAREFA"}))}).listen(0,"127.0.0.1",function(){require("fs").writeFileSync(process.argv[1]+"/porta",String(this.address().port))})' "$X" &
while [ ! -s "$X/porta" ]; do sleep 0.1; done
(while :; do cd "$X/ponte"; git pull -q --rebase 2>/dev/null || true; [ -f "$X/segredos" ] && ( . "$X/segredos"; PTS_URL="http://127.0.0.1:$(cat "$X/porta")" EXECUCAO_URL=lab RUNNER_TEMP="$X/tmp" node "$X/c/ponte/v2/executar.mjs" . > /dev/null 2>&1 || true ); git add -A; $G commit -qm r 2>/dev/null >&2 && git push -q 2>/dev/null; sleep 0.5; done) &
export PONTE_DEV1_ROTINA_ASSINATURA="$(cat "$X/a")" PONTE_DEV1_ROTINA_CIFRA="$(cat "$X/z")" ESPERA_S=1 ESPERA_VEZES=20
roda() { (cd "$X/c"; bash "$AQUI/conferir.sh" TSK-20261230-3XFNRZ 2>&1) && rc=0 || rc=$?; }
esperado() { node -e 'const c=require("crypto");console.log(c.createHash("sha256").update(c.createHmac("sha256",process.argv[1]).update("PONTE-PEDIDO/1:dev1-rotina").digest("base64")+"\n").digest("hex").slice(0,8))' "$1"; }
n=0; f() { n=$((n+1)); if [ "$1" = "$2" ]; then echo "ok $n - $3"; else echo "not ok $n - $3: veio [$1], esperado [$2]"; exit 1; fi; }
H=$(printf 'b%.0s' {1..64}); echo "export PTS_DEV1_TOKEN=novo PTS_DEV1_HMAC=$H" > "$X/segredos"; roda > "$X/s1"; f "$(cat "$X/s1") rc=$rc" "RESULTADO: status HTTP 200 · 8 letras $(esperado "$H") rc=0" "chaves certas: 200 e as 8 letras do HMAC da ponte; a saída não tem mais nada"
f "$(sort -u "$X/log")" "GET /pts/v1/tarefas/TSK-20261230-3XFNRZ" "só leitura de uma tarefa chegou ao servidor"
echo "export PTS_DEV1_TOKEN=velho PTS_DEV1_HMAC=$H" > "$X/segredos"; roda > "$X/s2"; f "$(cat "$X/s2") rc=$rc" "RESULTADO: status HTTP 401 · 8 letras $(esperado "$H") rc=1" "token errado: 401"
H2=$(printf 'c%.0s' {1..64}); echo "export PTS_DEV1_TOKEN=novo PTS_DEV1_HMAC=$H2" > "$X/segredos"; roda > "$X/s3"; f "$(cat "$X/s3") rc=$rc" "RESULTADO: status HTTP 200 · 8 letras $(esperado "$H2") rc=0" "HMAC trocado: 200, mas outras 8 letras"
echo "export PTS_DEV1_TOKEN= PTS_DEV1_HMAC=" > "$X/segredos"; roda > "$X/s4"; f "$rc" 1 "ponte sem os segredos: recusa ($(tail -1 "$X/s4" | cut -c1-90))"
rm "$X/segredos"; ESPERA_VEZES=3; roda > "$X/s5"; f "$(cat "$X/s5") rc=$rc" "PARAR: a ponte não respondeu a tempo rc=2" "ponte parada: para sozinho"
