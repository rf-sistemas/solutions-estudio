#!/bin/bash
# Contraprova: cada mutação desliga UMA parte da correção ou da volta; a suíte tem de cair.
set -uo pipefail; R=$(cd "$(dirname "$0")/../../.." && pwd); A="$R/supabase/procedimentos/nz1pnt_usuario_email.sql"; V="$R/supabase/procedimentos/nz1pnt_usuario_email_volta.sql"; ok=1
mut() { # $1 nome $2 a|v $3 original $4 mutado
  local a v; a=$(mktemp --suffix=.sql); v=$(mktemp --suffix=.sql); cp "$A" "$a"; cp "$V" "$v"; local alvo=$a; [ "$2" = v ] && alvo=$v
  python3 - "$alvo" "$3" "$4" <<'P' || { echo "$1 → trecho não encontrado"; ok=0; return; }
import sys; p,x,y=sys.argv[1:]; t=open(p).read()
for a,b in zip(x.split("@@"), y.split("@@")): assert t.count(a)==1, a; t=t.replace(a,b)
open(p,"w").write(t)
P
  chmod 644 "$a" "$v"; local s; s=$(PORTA=$((55620 + RANDOM % 50)) "$R/supabase/testes/usuario_email/rodar.sh" "$a" "$v" 2>&1)
  local pegos; pegos=$(echo "$s" | grep FALHA | sed -E 's/^ *[0-9]+ \| FALHA \| (U-[0-9]+).*/\1/' | tr '\n' ' ')
  echo "$s" | grep -q "TOTAL" || pegos="$pegos(suíte abortou)"
  [ -n "$pegos" ] && echo "$1 → pega por: $pegos" || { echo "$1 → NÃO PEGA"; ok=0; }; rm -f "$a" "$v"
}
mut "UM1 operador continua com o e-mail fabricado" a "update public.operadores set email = 'comercial@rflogistica.com.br'" "update public.operadores set email = email"
mut "UM2 mapa de quem decide não atualizado" a "update pts_hml.config set valor = jsonb_set(valor, '{renato.couto}', '\"comercial@rflogistica.com.br\"')" "update pts_hml.config set valor = valor"
mut "UM3 identidade fica com o e-mail antigo" a "set identity_data = identity_data || '{\"email\": \"comercial@rflogistica.com.br\", \"email_verified\": true}'" "set identity_data = identity_data"
mut "UM4 sem guarda de conta já existente" a "if exists (select 1 from auth.users where lower(email) = 'comercial@rflogistica.com.br' and id <> uid) then" "if false then"
mut "UM5 usuário fora dos metadados" a "|| '{\"usuario\": \"renato.couto\"}'" "|| '{}'"
mut "UM6 volta não devolve o mapa" v "update pts_hml.config set valor = r.humanos_email_antes where chave = 'humanos_email';" ""
mut "UM7 volta não devolve a identidade" v "update auth.identities set identity_data = r.identidade_antes, updated_at = now() where user_id = r.user_id and provider = 'email';" ""
mut "UM8 conferência desligada + operador sem trocar" a "  then raise exception 'conferência falhou: nada gravado'; end if;@@update public.operadores set email = 'comercial@rflogistica.com.br'" "  then null; end if;@@update public.operadores set email = email"
mut "UM9 conferência desligada + mapa sem trocar" a "  then raise exception 'conferência falhou: nada gravado'; end if;@@update pts_hml.config set valor = jsonb_set(valor, '{renato.couto}', '\"comercial@rflogistica.com.br\"')" "  then null; end if;@@update pts_hml.config set valor = valor"
[ $ok = 1 ] && echo "MUTACOES OK (todas pegas)" || { echo "MUTACOES: alguma não foi pega"; exit 1; }
