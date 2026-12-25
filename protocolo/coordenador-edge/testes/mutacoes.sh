#!/bin/bash
# Defeitos plantados numa CÓPIA do pacote (só no que esta entrega escreveu); cada um tem de derrubar o caso indicado.
# LOTE=4 de cada vez, um banco só. SO=regex roda só os defeitos daqueles casos (ex.: SO="ED-2[0-4]"). As cópias ficam na pasta temporária do sistema; o script não apaga nada.
set -uo pipefail; source "$(dirname "$0")/base.sh"; set +e; M=$(mktemp -d); n=0; LOTE=${LOTE:-4}
mut() { # nome | arquivo | caso | de | por
  [[ "$3" =~ ${SO:-.} ]] || return 0
  n=$((n+1)); local k=$n nome=$1 arq=$2 caso=$3 f; mkdir "$M/$k"; cp -r $ED/pacote "$M/$k/pacote"; cp -r $ED/sql "$M/$k/sql"
  case $arq in *.sql) f="$M/$k/sql/$arq";; *) f="$M/$k/pacote/$arq";; esac
  DE="$4" POR="$5" node "$ED/testes/plantar.mjs" "$f" || { echo "✖ $nome: âncora" > "$M/r$k"; return; }
  ( ED_PACOTE="$M/$k/pacote" ED_SQL="$M/$k/sql" timeout 200 node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$caso " $ED/testes/edge.test.mjs > "$M/s$k" 2>&1
    if grep -q "^✖ $caso " "$M/s$k"; then echo "✔ pego por $caso: $nome"; else echo "✖ NÃO pego por $caso: $nome"; tail -5 "$M/s$k"; fi > "$M/r$k" ) &
  [ $((n % LOTE)) = 0 ] && wait; }
mut "campainha roda a rodada da agenda sem evento" index.ts ED-01 'if (rota === "campainha") return await atender(req, p, opc);' ''
mut "aceita qualquer método" index.ts ED-01 'if (req.method !== "POST")' 'if (false)'
mut "agenda vira campainha" index.ts ED-05 '(agenda|preflight)' '(nunca|preflight)'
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
# ORD-20261224-A8VZH7ZB: E-1 a E-4
mut "E-1 volta: só o Registro fixado decide" index.ts ED-19 'registroVigente(registroReal, e.politica_d3)' '{ registro: registroReal, d3: "igual" }'
mut "política acima do teto do Registro libera" guarda.ts ED-20 'if (fora.length)' 'if (false)'
mut "libera o D3 bloqueado na Central" guarda.ts ED-22 'politica?.bloqueado !== false || ' ''
mut "libera outro agente junto" guarda.ts ED-22 'x === a ?' 'x.limites ?'
mut "libera D3 suspenso ou de outro papel" guarda.ts ED-22 'if (a.situacao !== "ativo" || a.papel !== "auditor")' 'if (false)'
mut "não confere o interruptor no meio da rodada" portas.ts ED-23 'if (grava(fn, op, p) && ' 'if (false && '
mut "acionar fora da conferência do interruptor" guarda.ts ED-23 '["ligar", "emitir", "acionar",' '["ligar", "emitir",'
mut "porta ignora o interruptor" protecao.sql ED-23 'lig boolean := pts_hml.d4_ac_ligado()' 'lig boolean := true'
mut "agenda roda sem ficha" index.ts ED-24 'if (e.ligado !== true || e.vez !== true)' 'if (e.ligado !== true)'
mut "ficha vale mais de uma vez" protecao.sql ED-24 "pedida_em > coalesce(atendida_em, '-infinity') and " ""
mut "ficha velha vale" protecao.sql ED-24 " and pedida_em > now() - interval '10 minutes'" ""
mut "porta aberta a quem não é o serviço" protecao.sql ED-24 'jsonb) to service_role;' 'jsonb) to service_role, anon;'
mut "cron não pede ficha" agendar.sql ED-15 " and pts_hml.d1_co_pedir('agenda')" ""
mut "preflight sem ficha" index.ts ED-25 'if (e.vez !== true) return' 'if (false) return'
mut "preflight exige URL do D3 no canal segregado" preflight.ts ED-28 'if (a.id === D3 && canal !== "central") continue;' ''
mut "preflight não confere chave nem delegação" preflight.ts ED-26 'try { await p.assinar(' 'try { if (false) await p.assinar('
mut "preflight não confere o formato da URL" preflight.ts ED-26 'if (!FORMATO[c?.tipo]?.test(url))' 'if (false)'
mut "preflight não confere o token" preflight.ts ED-26 'if (!token || /\s/.test(token))' 'if (false)'
mut "preflight não vê URL repetida" preflight.ts ED-26 'if (vistos.has(q + x))' 'if (false)'
mut "preflight não confere o endereço da campainha" preflight.ts ED-26 'if (d.url !==' 'if (false && d.url !=='
mut "preflight não confere a política do D3" preflight.ts ED-26 'if (v.d3.startsWith("recusado"))' 'if (false)'
mut "preflight conta o motivo na resposta" index.ts ED-26 'pronto: falhas.length === 0' 'pronto: falhas.length === 0, falhas'
# ORD-20261225-PWAXJT89: R-1
mut "R-1 volta: canal desligado do D3 está pronto" preflight.ts ED-29 'if (canal === "central" && d.d3?.ativo !== true)' 'if (false)'
mut "R-1 volta: emissor vencido do D3 está pronto" preflight.ts ED-29 'if (d.d3?.emissor !== "valido")' 'if (false)'
mut "exige canal ligado também no segregado" preflight.ts ED-30 'if (canal === "central" && d.d3?.ativo' 'if (d.d3?.ativo'
mut "emissor só conferido no canal da Central" preflight.ts ED-30 'if (d.d3?.emissor !== "valido")' 'if (canal === "central" && d.d3?.emissor !== "valido")'
mut "estado do canal não verificado passa" preflight.ts ED-31 'd.d3?.ativo !== true' 'd.d3?.ativo === false'
mut "estado do emissor não verificado passa" preflight.ts ED-31 'd.d3?.emissor !== "valido"' '["vencido", "desligado", "ausente"].includes(d.d3?.emissor)'
mut "banco não olha a validade" preflight_r1.sql ED-29 "when e.expira_em <= now() then 'vencido' " ""
mut "banco não olha o emissor desligado" preflight_r1.sql ED-29 "when e.ativo then 'valido' else 'desligado' end" "else 'valido' end"
mut "banco chama emissor ausente de válido" preflight_r1.sql ED-29 "when e.id is null then 'ausente'" "when e.id is null then 'valido'"
mut "banco diz canal sempre ligado" preflight_r1.sql ED-29 "'ativo', c.ativo" "'ativo', true"
wait; cat $(ls "$M"/r* | sort -V); p=$(cat "$M"/r* | grep -c "^✔ pego por"); echo "defeitos pegos: $p de $n"; [ "$p" = "$n" ]
