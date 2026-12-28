#!/bin/bash
# ORD-20261227-7N61AYDE · defeitos plantados: cada um tem de ser pego por algum teste. PG16 descartável em PGHOST/PGPORT (nunca o HML).
# Chamado por rodar.sh (FUNCAO_ANTES, INCIDENTES e SQL_LEITURA já exportados)
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); DE=${1:-$FUNCAO_ANTES}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; pegos=0; nao=0
plantar() { # nome | arquivo (js:<f> = na função encaixada; sql:<f> = no SQL do pacote) | de | para
  rm -rf "$T/f" "$T/p"; node "$AQ/encaixar.mjs" "$DE" "$T/f" > /dev/null || exit 1; cp -r "$AQ" "$T/p"
  local alvo; case $2 in js:*) alvo="$T/f/${2#js:}";; sql:*) alvo="$T/p/sql/${2#sql:}";; esac
  python3 -c 'import sys; p,a,b=sys.argv[1:]; s=open(p).read(); assert s.count(a)==1, "trecho não achado"; open(p,"w").write(s.replace(a,b))' "$alvo" "$3" "$4" || { echo "? $1"; nao=$((nao+1)); return; }
  if FUNCAO="$T/f" node --test "$T/p/testes/classificacao.test.mjs" > /dev/null 2>&1 && FUNCAO="$T/f" node --test "$T/p/testes/sql.test.mjs" > /dev/null 2>&1; then echo "✖ NÃO pego: $1"; nao=$((nao+1)); else echo "✔ pego: $1"; pegos=$((pegos+1)); fi; }
plantar "520 sem âncora: «após validar em laboratório» deixa de ser condição" js:neutro.mjs '(^|[.!;:,\n] ?)(?:validar' '()(?:validar'
plantar "339 sem o D3: «após a entrega, encaminhe ao D1» deixa de ser condição" js:neutro.mjs ',? (?:(?:ao|para o|pro|pra o) d3|para (?:a )?auditoria)\b/g, " "]' '/g, " "]'
plantar "373 largo: qualquer «depende da minha aprovação» deixa de ser condição" js:neutro.mjs '\b(?:o|do|no|com o) que depende' '\b(?:(?:o|do|no|com o) que )?depende'
plantar "520 com «e»: «precisa testar e validar em laboratório» deixa de ser condição" js:neutro.mjs '(^|[.!;:,\n] ?)(?:validar' '(^|[.!;:,\n] ?|\be )(?:validar'
plantar "373 de outra pessoa: «o que depende da autorização do Renato» deixa de ser condição" js:neutro.mjs 'que depende d[ae] minha (?:assinatura|autorizacao|aprovacao)(?: (?:ou|e) (?:d[ae] )?(?:minha )?(?:assinatura|autorizacao|aprovacao))?(?! (?:d[aeo]s?|pel[ao]s?)\b)' 'que depende d[ae] (?:minha |sua )?(?:assinatura|autorizacao|aprovacao)'
plantar "SQL com «e»: o banco solta «testar e validar em laboratório»" sql:enc_neutro.sql '(^|[.!;:,\n] ?)(?:validar' '(^|[.!;:,\n] ?|\ye )(?:validar'
plantar "JS e SQL divergem: o banco aceita «após a entrega» sem o D3" sql:enc_neutro.sql ',? (?:(?:ao|para o|pro|pra o) d3|para (?:a )?auditoria)\y'"'"', '"'"' '"'"', '"'"'g'"'"'),' "', ' ', 'g'),"
plantar "o neutro não é aplicado no condicao(): a pergunta da 339 volta a citar condição" js:intencao.mjs 'if (!CONDICAO.test(neutro(normEnc(texto)))) return null;' 'if (!CONDICAO.test(normEnc(texto))) return null;'
plantar "o motivo do limite volta a parecer teto" js:encaminhar.mjs 'motivo: uso ?' 'motivo: false ?'
plantar "a tela volta a esconder a recusa" sql:texto_sem_registro.sql "'^[ \\t]*REGISTRO[ \\t]*:[ \\t]*(?=" "'^[ \\t]*REGISTRO-NUNCA[ \\t]*:[ \\t]*(?="
echo "defeitos: $pegos pegos, $nao não pegos"; [ $nao = 0 ]
