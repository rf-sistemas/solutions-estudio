#!/bin/bash
# bash correcao-operacao/testes/contraprovas.sh   Tira uma parte da correção por vez; o caso dela tem de cair. Uma cópia da árvore e um banco por defeito, 3 por vez. SO='M0[12]' = só esses.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-56990}; source "$AQUI/base.sh"; export S=$T/cp; mkdir "$S"
um() { IFS='#' read -r n arq de para caso nome <<< "$1"; d=$S/$n; mkdir -p "$d/protocolo/joana-integral/v18"; cp -r "$RZ/protocolo/joana-integral/v18/mcp-estudio-$ORIGEM" "$d/protocolo/joana-integral/v18/"; cp -r "$RZ/identificacao-operacao" "$RZ/correcao-operacao" "$RZ/integracao-operacao" "$RZ/operacional-joana" "$d/"
  DE="$de" PARA="$para" node -e 'const fs=require("fs"),f=process.argv[1],s=fs.readFileSync(f,"utf8"),a=process.env.DE;if(s.split(a).length!==2)process.exit(1);fs.writeFileSync(f,s.replace(a,()=>process.env.PARA))' "$d/correcao-operacao/$arq" || { echo "✖ $n o defeito não entrou · $nome"; return; }
  db=$(echo "$n" | tr M m); banco "$db" "$d" || { echo "✖ $n SQL não instala"; return; }; montar "$d" "$db" "$d/correcao.test.mjs" || { echo "✖ $n não montou"; return; }
  INDICE="$T/indice-$db.ts" $N --test-name-pattern="$caso" "$d/correcao.test.mjs" > "$d/s" 2>&1; sed -i '/failing tests/,$d' "$d/s"
  grep -qE "^✖ $caso" "$d/s" && echo "✔ $n pego por $caso · $nome" || { echo "✖ $n ESCAPOU de $caso · $nome"; tail -5 "$d/s"; }; }
Q=sql/correcao.sql; E=mcp/operacao.ts
lista=("M01#$E#if (nome === \"pts_comentar\" && r?.ordem === null)#if (false)#CO-01#a nota volta a dizer que não há ordem"
 "M02#$Q#and joana_op.ordem_existe(x.reserva) then#and false then#CO-01#o registro da nota guarda ordem nula"
 "M03#$E#return (await recuperada(nome, f.resultado, f.codigo)) ?? {#return {#CO-02#a emissão com resposta perdida não segue"
 "M04#$Q#or (estado in ('falhou','parcial') and ferramenta#or (false and ferramenta#CO-03#a gravação tardia não é reconhecida"
 "M05#$Q#'parecidas', todas)#'parecidas', par)#CO-05#a resposta volta a omitir as já citadas"
 "M06#$E#.max(200).optional()#.max(20).optional()#CO-06#a lista não cabe de volta"
 "M07#$Q#z where parecida or ultima_ordem or perdida;#z where parecida or perdida;#CO-07#a última ordem deixa de ser exigida e listada"
 "M08#$Q#not codigo = any(p_distinta_de) and (parecida#p_distinta_de = '{}' and (parecida#CO-05#citar qualquer uma libera todas"
 "M09#$E#distinta_de: a.distinta_de ?? []#distinta_de: []#CO-09#a retomada ignora distinta_de"
 "M10#$E#if (nome === \"ordem_retomar_pendente\") retomarPendente = fn;##CO-10#a ordem gravada nunca é acionada"
 "M11#$E#const o = v.veredito === \"repetida\" && #const o = false && #CO-10#retomar uma concluída não olha a ordem"
 "M12#$Q#from joana_op.operacao where usuario = u and codigo = p->>'codigo'); end if;#from joana_op.operacao where codigo = p->>'codigo'); end if;#CO-11#outro login lê a ordem"
 "M13#$Q#'acionar_pendente', o.estado = 'pendente' and a.id is null and not o.reacionar#'acionar_pendente', o.estado = 'pendente'#CO-13#sem conferir se já houve acionamento nem se a Central já cuida"
 "M14#$E#if (o.acionar_pendente && retomarPendente)#if (retomarPendente)#CO-13#tenta acionar mesmo quando a Central já registrou"
 "M15#$E#porta(\"ordem\", { codigo }).catch(() => undefined)#porta(\"ordem\", { codigo })#CO-15#a Edge corrigida quebra sobre o SQL de antes"
 "M17#$Q#p_ferramenta = 'ordem_emitir' or p_ferramenta = 'pts_comentar' and#false and p_ferramenta = 'pts_comentar' and#CO-17#a ordem que saiu de uma nota não conta como ordem"
 "M18#$Q#(parecida or perdida or not codigo#(parecida or not codigo#CO-17#ter o código da operação basta, mesmo com a resposta da emissão perdida"
 "M19#$Q#p_ferramenta = 'ordem_emitir' or p_ferramenta = 'pts_comentar' and coalesce(p_args->>'para', '') in ('dev1-claude','desenvolvedor-2','desenvolvedor-3');#p_ferramenta = 'ordem_emitir';#CO-18#nota para agente depois de ordem com resposta perdida vira outra ordem"
 "M20#$Q# and not coalesce(resultado, '{}') ? 'acionamento' and not coalesce(resultado->'ordem', '{}') ? 'acionamento' and# and#CO-19#toda nota para agente passa a segurar a ordem seguinte"
 "M21#$E#a.pendente ? \`Está PENDENTE#false ? \`Está PENDENTE#CO-20#o aviso não diz que está pendente nem o que usar"
 "M22#$E#catch(() => undefined)#catch(() => null)#CO-20#sem conseguir ler, afirma o que não sabe"
 "M23#$Q#case when estado = 'falhou' and joana_op.conferir_em(ferramenta) is not null then#case when false then#CO-21#a lista volta a dizer sem efeito"
 "M24#$E#f.conferir_em ? #false ? #CO-21#o erro volta a mandar retomar sem conferir"
 "M16#sql/volta.sql#'ordem emitida; acionamento sem confirmação'#'ordem emitida'#CO-16#a volta não devolve o texto exato")
[ -z "${SO:-}" ] || { L=(); for i in "${lista[@]}"; do [[ $i =~ ^$SO ]] && L+=("$i"); done; lista=("${L[@]}"); }
export -f um montar banco ap; export RZ ORIGEM T N AQUI PSQL; printf '%s\0' "${lista[@]}" | xargs -0 -P 3 -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$S/m"; echo "$(grep -c '^✔' "$S/m") de ${#lista[@]} pegos"; ! grep -q '^✖' "$S/m"
