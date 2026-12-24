#!/bin/bash
# Defeitos plantados numa CÓPIA do pacote (só no que esta entrega escreveu); cada um tem de derrubar o caso indicado.
# LOTE=4 de cada vez, um banco só. As cópias ficam na pasta temporária do sistema; o script não apaga nada.
set -uo pipefail; source "$(dirname "$0")/base.sh"; set +e; M=$(mktemp -d); n=0; LOTE=${LOTE:-4}
mut() { # nome | arquivo | caso | de | por
  n=$((n+1)); local k=$n nome=$1 arq=$2 caso=$3 f; mkdir "$M/$k"; cp -r $ED/pacote "$M/$k/pacote"; cp -r $ED/sql "$M/$k/sql"
  case $arq in *.sql) f="$M/$k/sql/$arq";; *) f="$M/$k/pacote/$arq";; esac
  DE="$4" POR="$5" node "$ED/testes/plantar.mjs" "$f" || { echo "✖ $nome: âncora" > "$M/r$k"; return; }
  ( ED_PACOTE="$M/$k/pacote" ED_SQL="$M/$k/sql" node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$caso " $ED/testes/edge.test.mjs > "$M/s$k" 2>&1
    if grep -q "^✖ $caso " "$M/s$k"; then echo "✔ pego por $caso: $nome"; else echo "✖ NÃO pego por $caso: $nome"; tail -5 "$M/s$k"; fi > "$M/r$k" ) &
  [ $((n % LOTE)) = 0 ] && wait; }
mut "campainha roda a rodada da agenda sem evento" index.ts ED-01 'if (!agenda) return await atender(req, p, opc);' ''
mut "aceita qualquer método" index.ts ED-01 'if (req.method !== "POST")' 'if (false)'
mut "agenda vira campainha" index.ts ED-05 '.endsWith("/agenda")' '.endsWith("/nunca")'
mut "o motivo da falha vai na resposta" index.ts ED-09 'erro: "coordenador indisponível" }, 503' 'erro: String(e) }, 503'
mut "a plataforma não segura a rodada" index.ts ED-07 '(globalThis as any).EdgeRuntime?.waitUntil?.(r);' ''
mut "segue sem segredo" portas.ts ED-09 'if (!v) throw new Error("falta o segredo " + n); return v;' 'return v ?? "";'
mut "erro do banco lido como resposta" portas.ts ED-09 'if (!r.ok) throw' 'if (false) throw'
mut "assina sem conferir a delegação" portas.ts ED-11 'if (!c.ok) throw' 'if (false) throw'
mut "aceita chave do Renato por conta própria" portas.ts ED-10 '() => Promise.reject(new Error("CUSTÓDIA: a chave do GitHub ainda não foi aceita pelo registro"))' '() => Promise.resolve()'
mut "não confere a última chave aceita" portas.ts ED-10 'return d?.impressao ? d : null; }' 'return d?.impressao ? { impressao: "bafb0b" } && null : null; }'
mut "passkey sempre válida" portas.ts ED-18 'return await K.conferirPasskey((await contexto()).passkey, corpo, assinatura);' 'return null;'
mut "falha do canal contada como aceita" portas.ts ED-12 'status: p.status_http' 'status: 200'
mut "agenda chama com o acionamento desligado" agendar.sql ED-15 " and coalesce(pts_hml.cfg('d4_acionamento')->'ligado' = 'true'::jsonb, false)" ""
mut "agenda chama endereço de fora" agendar.sql ED-15 "u ~ '^https://[a-z0-9]{20}\\.supabase\\.co/functions/v1/[a-z0-9-]+\$'" "u is not null"
wait; cat $(ls "$M"/r* | sort -V); p=$(cat "$M"/r* | grep -c "^✔ pego por"); echo "defeitos pegos: $p de $n"; [ "$p" = "$n" ]
