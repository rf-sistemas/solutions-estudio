#!/bin/bash
# Confere, sem conversa com o D1, se a ponte dos agentes responde com as chaves atuais dele. Roda no ambiente da rotina do D1, na raiz do clone do solutions-estudio.
# Só LÊ: pede a chave dos pedidos e lê uma tarefa. Não pega ordem, não grava fase nem nota. Mostra o status HTTP e 8 letras de um hash; nunca chave, tarefa ou variável de ambiente.
# Uso: bash conferir.sh <código da tarefa>
set -euo pipefail
umask 077; T=${1:?código da tarefa}; [[ $T =~ ^TSK-[0-9A-Z-]{6,30}$ ]] || { echo "PARAR: código de tarefa inválido"; exit 3; }
A=dev1-rotina; W=$(mktemp -d); unset PONTE_CHAVES
[ -n "${PONTE_DEV1_ROTINA_ASSINATURA:-}" ] && [ -n "${PONTE_DEV1_ROTINA_CIFRA:-}" ] || { echo "PARAR: este ambiente não tem as chaves da rotina do D1"; exit 3; }
git fetch -q origin main ponte-agentes
git worktree add -q --detach "$W/main" origin/main; git worktree add -q --detach "$W/p" origin/ponte-agentes
AG="$W/main/ponte/v2/agente.mjs"
ir() { # json → deixa a resposta em $R
  local f id i; f=$(node "$AG" pedir "$W/p" $A "$1"); id=$(basename "$f" .json); R="$W/p/ponte/respostas/$id.json"
  git -C "$W/p" add "ponte/pedidos/$id.json"; git -C "$W/p" -c user.name=Claude -c user.email=noreply@anthropic.com commit -qm "$A: pedido $id"
  for i in 1 2 3 4; do git -C "$W/p" push -q origin HEAD:ponte-agentes 2>/dev/null && break; [ $i != 4 ] || { echo "PARAR: não consegui enviar o pedido ao ramo ponte-agentes"; exit 2; }
    sleep 3; git -C "$W/p" fetch -q origin ponte-agentes; git -C "$W/p" rebase -q FETCH_HEAD; done
  for ((i=0;i<${ESPERA_VEZES:-60};i++)); do sleep "${ESPERA_S:-8}"; git -C "$W/p" fetch -q origin ponte-agentes; git -C "$W/p" checkout -q --detach FETCH_HEAD; [ ! -f "$R" ] || return 0; done
  echo "PARAR: a ponte não respondeu a tempo"; exit 2; }
ir '{"acao":"chave_pedido"}'
node "$AG" guardar-chave "$R" $A > /dev/null 2>&1 || { echo "RESULTADO: a ponte recusou o pedido de chave ($(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).motivo || "sem motivo"' "$R"))"; exit 1; }
K="${TMPDIR:-/tmp}/ponte-$A-$(id -u)/pedido.key"; L=$(sha256sum < "$K" | cut -c1-8)
ir "{\"acao\":\"tarefa\",\"tarefa\":\"$T\"}"
S=$(node "$AG" ler "$R" $A | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{const r=JSON.parse(s),c=r.conteudo||{};console.log(c.resultado?.status ?? "sem status ("+String(c.erro||r.motivo||r.situacao).slice(0,120)+")")})')
echo "RESULTADO: status HTTP $S · 8 letras $L"; [ "$S" = 200 ]
