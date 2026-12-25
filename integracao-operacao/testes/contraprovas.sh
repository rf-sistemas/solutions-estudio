#!/bin/bash
# bash integracao-operacao/testes/contraprovas.sh   Cada defeito plantado tem de derrubar o caso dele. Uma cópia da árvore e um banco por defeito, 3 por vez; cerca de 1 min.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-56930}; source "$AQUI/../../ritmo-central/testes/base.sh" > /dev/null; set +e; echo 'export { arquivos };' >> "$X/apoio.mjs"
export R=$(cd "$AQUI/../.." && pwd) S=$T/cp; mkdir "$S"
um() { IFS='#' read -r n arq de para caso nome <<< "$1"; d=$S/$n; mkdir -p "$d/protocolo/joana-integral/v18"; cp -r "$R/protocolo/joana-integral/v18/mcp-estudio-v29" "$d/protocolo/joana-integral/v18/"; cp -r "$R/identificacao-operacao" "$R/integracao-operacao" "$R/operacional-joana" "$d/"
  I=$d/protocolo/joana-integral/v18/mcp-estudio-v29; case $arq in index|limite) f=$I/$arq.ts;; *) f=$d/identificacao-operacao/$arq;; esac
  DE="$de" PARA="$para" node -e 'const fs=require("fs"),f=process.argv[1],s=fs.readFileSync(f,"utf8"),a=process.env.DE;if(s.split(a).length!==2)process.exit(1);fs.writeFileSync(f,s.replace(a,()=>process.env.PARA))' "$f" || { echo "✖ $n o defeito não entrou · $nome"; return; }
  db=$(echo "$n" | tr M m); $PSQL -q -c "create database $db template ritmo" && $PSQL -d $db -q -v ON_ERROR_STOP=1 -f "$d/identificacao-operacao/sql/operacao.sql" || { echo "✖ $n SQL não instala"; return; }
  sed -i "s/molde ?? \"op\"/molde ?? \"$db\"/" "$d/integracao-operacao/testes/ordem.test.mjs"
  node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$caso" "$d/integracao-operacao/testes/ordem.test.mjs" > "$d/s" 2>&1; sed -i '/failing tests/,$d' "$d/s"
  grep -qE "^✖ $caso" "$d/s" && echo "✔ $n pego por $caso · $nome" || { echo "✖ $n ESCAPOU de $caso · $nome"; tail -5 "$d/s"; }; }
Q=sql/operacao.sql
lista=("M01#index#ordem_id: reserva ?? K.novoIdOrdem(agora)#ordem_id: K.novoIdOrdem(agora)#OI-01#a ordem ignora o número reservado"
 "M02#index#24, undefined, undefined, op?.reserva)#24)#OI-09#a nota convertida ignora o número reservado"
 "M03#index#if (data?.papel !== \"joana\") throw new Error(\"só o login PRÓPRIO da Joana emite#if (false) throw new Error(\"só o login PRÓPRIO da Joana emite#OI-02#sem a guarda de papel"
 "M04#index#if (!v.ok) throw new Error(\"ordem recusada: \" + v.motivo);##OI-02#sem conferir a assinatura e a delegação"
 "M05#index#Deno.env.get(\"MCP_ORCAMENTO\")#'{\"geral\":60,\"consolidada\":120,\"conexao_por_minuto\":300,\"escritas\":90,\"reserva_ordens\":30,\"reenvio_min\":10}'#OI-13#orçamento ligado sem ninguém pedir"
 "M06#limite#REPETE_SEM_DUPLICAR: string[] = [];#REPETE_SEM_DUPLICAR: string[] = [\"pts_comentar\", \"comentar_demanda\"];#OI-13#a regra antiga responde no lugar da fila"
 "M07#limite#, \"operacao_retomar\"];#];#OI-13#operacao_retomar fora das escritas"
 "M08#mcp/operacao.ts#  ordem_emitir: (a) => [a.tarefa], pts_comentar#  pts_comentar#OI-03#ordem fora da fila"
 "M09#$Q#  perform pg_advisory_xact_lock(hashtextextended('joana_op:' || u::text, 0)); t := coalesce(p_agora, clock_timestamp());#  t := coalesce(p_agora, clock_timestamp());#OI-03#sem trava por login"
 "M10#$Q#return exists (select 1 from pts_hml.ordens where ordem_id = p_id);#return false;#OI-04#não procura a ordem reservada na Central"
 "M11#$Q#return exists (select 1 from pts_hml.ordens where ordem_id = p_id);#return false;#OI-05#o mesmo, com a conclusão perdida"
 "M12#$Q#coalesce(r.reserva, p_reserva,#coalesce(p_reserva,#OI-06#a retomada perde o número reservado"
 "M13#$Q#codigo = any(p_apos) and a = any(alvos)), 0)#codigo = any(p_apos)), 0)#OI-08#código de outra tarefa vale")
export -f um; printf '%s\0' "${lista[@]}" | xargs -0 -P 3 -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$S/m"; echo "$(grep -c '^✔' "$S/m") de ${#lista[@]} pegos"; ! grep -q '^✖' "$S/m"
