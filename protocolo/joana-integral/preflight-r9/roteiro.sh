#!/bin/bash
# Instalação DESLIGADA e volta do SQL da Joana nativa v1.8.3-r9, idempotentes. Só o banco: a Edge Function é o passo 3 do PREFLIGHT.md.
#   PSQL="psql <conexão>" bash roteiro.sh conferir
#   PSQL="psql <conexão>" CONFIRMO=instalar-desligada bash roteiro.sh instalar
#   PSQL="psql <conexão>" CONFIRMO=voltar bash roteiro.sh volta
# Nunca liga "encaminhar". Rodar no HML depende de autorização do Renato; esta ordem só o ensaiou em laboratório.
set -euo pipefail
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SHA=a034ff040fd673a32aa4bc1223783a9bab3647b6; V=protocolo/joana-integral/v183
: "${PSQL:?informe PSQL}"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
pare() { echo "PARAR: $*" >&2; exit 1; }
conferir() { $PSQL -X -qtA -F ' | ' -v ON_ERROR_STOP=1 -c "set default_transaction_read_only = on" -f "$AQ/conferir.sql" > "$T/c" || pare "a conferência não rodou"; }
estado() { conferir; sed -n 's/^0 | ESTADO | [A-Z]* | //p' "$T/c"; }
peca() { # tira do git, pelo commit auditado, e confere o sha256 fixado aqui
  git -C "$AQ" cat-file -e "$SHA" 2>/dev/null || git -C "$AQ" fetch -q origin "$SHA"; git -C "$AQ" show "$SHA:$V/$1" > "$T/$1"
  echo "$2  $T/$1" | sha256sum -c --quiet || pare "sha256 de $1 não confere"; }
case "${1:-}" in
conferir) conferir; cat "$T/c"; ! grep -qE '\| FALTA( \||$)' "$T/c" ;;
instalar)
  e=$(estado); case "$e" in
    instalada_desligada) echo "nada a fazer: a r9 já está instalada e desligada"; exit 0 ;;
    ausente) ;; *) pare "estado '$e'; ver PREFLIGHT.md, critérios de parada" ;; esac
  if grep -E '\| (FALTA|DIFERE) \|' "$T/c" >&2; then [ "${ACEITO_DIFERE:-}" = sim ] && ! grep -q '| FALTA |' "$T/c" || pare "há guarda em FALTA ou DIFERE"; fi
  [ "${CONFIRMO:-}" = instalar-desligada ] || pare "falta CONFIRMO=instalar-desligada"
  peca joana_integral_v1_8_3_encaminhar.sql 0394631515e0c98a054e4ac92e9bdc1f38b09e1452a22a8238c5f4d5b760aa71
  $PSQL -X -q -v ON_ERROR_STOP=1 -f "$T/joana_integral_v1_8_3_encaminhar.sql" || pare "a instalação falhou; a transação foi desfeita"
  e=$(estado); [ "$e" = instalada_desligada ] && ! grep '| FALTA |' "$T/c" >&2 || pare "depois de instalar: '$e'. Rodar a volta"
  echo "instalada e DESLIGADA" ;;
volta)
  e=$(estado); case "$e" in
    ausente) echo "nada a fazer: a r9 não está no banco"; exit 0 ;;
    trilha_sem_porta) echo "nada a fazer: a porta já saiu e a trilha está preservada"; exit 0 ;;
    divergente) pare "as funções não são as da r9; não mexer sem comparar" ;; esac
  [ "${CONFIRMO:-}" = voltar ] || pare "falta CONFIRMO=voltar"
  peca joana_integral_v1_8_3_encaminhar_volta.sql 304c9fd179d6abbc0a9b2f8153791b941c2b91a1cbae8d7812123f6b5ad6231e
  $PSQL -X -q -v ON_ERROR_STOP=1 -c "update joana_memoria.config set valor = 'false' where chave = 'encaminhar'"
  $PSQL -X -q -v ON_ERROR_STOP=1 -f "$T/joana_integral_v1_8_3_encaminhar_volta.sql" 2> "$T/e" || { cat "$T/e" >&2; pare "a volta falhou; a transação foi desfeita e o encaminhar ficou desligado"; }
  echo "volta feita: $(estado)" ;;
*) echo "uso: roteiro.sh conferir | instalar | volta"; exit 2 ;;
esac
