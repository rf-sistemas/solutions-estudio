#!/bin/bash
# D4 · mutações: cada uma quebra UMA regra do classificador/coordenador; a suíte de unidade tem de falhar ("morta"). Restaura sempre.
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"; T=autonomia-d4/testes
F=autonomia-d4/fila/classificar.mjs; C=autonomia-d4/coordenacao/proximo-passo.mjs
D=autonomia-d4/coordenacao/disparador.mjs; A=autonomia-d4/coordenacao/autoria-github.mjs; U=autonomia-d4/coordenacao/autoria.mjs
L=autonomia-d4/coordenacao/laco.mjs; M=autonomia-d4/mcp/central-fila.ts
for x in F C D A U L M; do cp "${!x}" /tmp/d4_$x.bak; done
restaura() { for x in F C D A U L M; do cp /tmp/d4_$x.bak "${!x}"; done; }
trap restaura EXIT
mortas=0; total=0
mut() {   # arquivo, de, para, nome
  total=$((total+1)); restaura
  python3 -c "import sys;p,a,b=sys.argv[1:4];s=open(p).read();assert a in s,('trecho não achado: '+a);open(p,'w').write(s.replace(a,b,1))" "$1" "$2" "$3" || { echo "MUT-$total ($4): trecho não achado"; return; }
  if node --test "$T/fila.test.mjs" "$T/mcp.test.mjs" "$T/coordenacao.test.mjs" "$T/disparador.test.mjs" "$T/autoria-github.test.mjs" "$T/v1b.test.mjs" >/dev/null 2>&1; then echo "MUT-$total VIVA: $4"; else echo "MUT-$total morta: $4"; mortas=$((mortas+1)); fi
}
mut "$F" 'else if (v.em <= t) marca(o, "vencida"' 'else if (false) marca(o, "vencida"' "vencida nunca é marcada (o defeito original)"
mut "$F" 'if (v.legado) marca(o, "sem_validade_legado"' 'if (v.legado && v.proposto > t) marca(o, "sem_validade_legado"' "proposta de 48 h vira validade oficial"
mut "$F" 'aguarda.push("rotina do próprio agente' 'aguarda.push("janela aberta que liste o agente"); void ("rotina do próprio agente' "agente bloqueado tratado como espera de janela"
mut "$F" 'VERSAO_CLASSIFICADOR = "FILA-D4/3"' 'VERSAO_CLASSIFICADOR = "FILA-D4/3" ' "controle: troca sem efeito (deve ficar VIVA)"
mut "$F" 'ordemNum(c) > ordemNum(o)' 'ordemNum(c) !== ordemNum(o)' "superada também por ordem ANTERIOR"
mut "$F" '`${o?.para ?? "?"}|${o?.tarefa ?? "-"}|${finalidadeDe(o)}`' '`${o?.para ?? "?"}|${o?.tarefa ?? "-"}`' "chave sem finalidade"
mut "$F" 'for (const o of g.slice(1)) marca(o, "duplicada"' 'for (const o of g.slice(2)) marca(o, "duplicada"' "duplicada ignorada"
mut "$F" '(o.estado === "acionada" && !recebeu(o))' '(o.estado === "acionada" || o.estado === "recebida")' "recebida vencida tratada como vencida"
mut "$C" 'if (parecer === "CORRIGIR") {' 'if (parecer === "XCORRIGIR") {' "parecer CORRIGIR ignorado"
mut "$C" '["vencida", "superada", "duplicada"].includes' '["superada", "duplicada"].includes' "vencida anda o ciclo"
mut "$C" 'if (n > max)' 'if (false)' "sem limite de rodadas"
mut "$C" 'if (c?.categoria === "pendente_valida" && ret?.pode_retomar)' 'if (false)' "recuperação ignora a ordem retomável (emitiria outra)"
mut "$C" 'if (c?.parada) return' 'if (false) return' "sessão parada não vai à decisão"
mut "$F" 't - ult > silencio * 60000' 'false' "vigia de sessão parada desligado"
mut "$C" 'if (opc.exigirHistorico !== false && !(hist && hist.tarefa === tarefa && hist.completo === true))' 'if (false)' "H-2: decide sobre histórico parcial (painel de 3 dias)"
mut "$C" ': pv.commit !== alvo.commit ?' ': false ?' "V-4: aceita parecer sobre commit diferente do auditado"
mut "$C" ': !ultimaEntrega || ultimaEntrega.commit !== alvo.commit ?' ': false ?' "V-4: aceita auditoria de entrega que não é a mais recente"
mut "$C" ': pv.ordem !== o.codigo ?' ': false ?' "V-4: aceita parecer que cita outra ordem"
mut "$C" 'if (at && !at.autenticado && !opc.aceitarSemEd25519)' 'if (false)' "V-5: aceita parecer não autenticado no modo estrito"
mut "$C" 'if (au.d3) return' 'if (false) return' "V-6: D3 audita entrega com commit próprio"
mut "$C" 'if (!ent) return res("entrega-sem-vinculo"' 'if (false) return res("entrega-sem-vinculo"' "V-1: encaminha entrega sem a linha ENTREGA"
# v16 final (parecer D3 db9a5df): G-1, G-2, G-5 no disparador; V-6 na porta do GitHub
mut "$D" 'typeof portas.interruptor === "function" && (await portas.interruptor()) === true' 'true' "G-2: interruptor ausente deixa a rodada rodar"
mut "$D" '`${opc.dono ?? "disparador"}:${randomUUID()}`' 'opc.dono ?? "disparador"' "G-1: dono padrão compartilhado"
mut "$D" 'if (dono && ate > t) return false' 'if (dono && dono !== d && ate > t) return false' "G-1: o mesmo dono toma a vez duas vezes"
mut "$D" 'return portas.emitir({ ...limpa, rotina: ORIGEM_DISPARADOR });' 'return portas.emitir(o);' "G-5: disparador emite sem marca de rotina e com conhecidas"
mut "$A" 'identidades.confirmadas_por !== "renato.couto"' 'false' "V-6: identidades do D3 sem confirmação do Renato"
mut "$A" 'if (!repos.includes(repo))' 'if (false)' "V-6: repositório fora da lista"
mut "$U" '|| logins.includes((c.al || "").toLowerCase()) ' '' "V-6: login do GitHub ignorado na regra de autoria"
# V-1b (proposta do D1, FS-6): o passo do D4 confere a entrega pelo padrão ENTREGA do D1 quando injetado
mut "$C" 'if (opc.conferirConclusao) {' 'if (false) {' "V-1b: conferência do padrão ENTREGA desligada (FS-6 volta)"
mut "$C" 'if (!cf.ok) return res("entrega-fora-do-padrao"' 'if (false) return res("entrega-fora-do-padrao"' "V-1b: recusa do padrão ignorada"
mut "$C" '{ escopo: opc.escopo, ordem: o.codigo, pontas: opc.pontas }' '{ escopo: opc.escopo, pontas: opc.pontas, exigirRamoDaOrdem: false }' "V-1b: ramo da ordem (E-6) não conferido"
mut "$C" '{ escopo: opc.escopo, ordem: o.codigo, pontas: opc.pontas }' '{ escopo: opc.escopo, ordem: o.codigo }' "V-1b: ponta do ramo (E-7) não conferida"
mut "$L" 'conferirConclusao: opc.conferirConclusao, escopo: opc.escopo, pontas: opc.pontas });' '});' "V-1b: o laço não repassa o padrão ENTREGA"
mut "$M" 'if (extras.padraoEntrega) Object.assign' 'if (false) Object.assign' "V-1b: o MCP não repassa o padrão ENTREGA"
echo "mutações: $mortas de $((total-1)) mortas (+1 de controle, que deve ficar viva)"
