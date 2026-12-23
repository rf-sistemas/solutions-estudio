# Contraprovas (carregado por rodar.sh mutacoes): cada defeito plantado tem de ser pego pelo teste indicado. Quatro por vez.
JS=$A/aviso-imediato.js; mkdir "$T/m"
mut() { # id arquivo(js|sql) suite testes original trocado
  local id=$1 f=$JS s=$SQL; [ "$2" = sql ] && f=$SQL
  python3 - "$f" "$T/m/$id" "$5" "$6" <<'PY' || { echo "FALHA $id trecho não encontrado uma vez" > "$T/m/$id.r"; return; }
import sys; a,b,x,y=sys.argv[1:]; t=open(a).read(); assert t.count(x)==1; open(b,"w").write(t.replace(x,y))
PY
  [ "$2" = sql ] && s=$T/m/$id; banco "$id" "$s"
  if [ "$2" = js ]; then export MODULO=$T/m/$id; fi
  suite "$id" "$3" "$4" > "$T/m/$id.out"
  if grep -q '^ℹ fail [1-9]' "$T/m/$id.out" && grep -qE "^✖ ($4)" "$T/m/$id.out"; then echo "ok    $id pego por $(grep -oE '^✖ [ST][0-9]+' "$T/m/$id.out" | cut -c5- | sort -u | paste -sd,): $7"; else echo "FALHA $id passou despercebido: $7"; fi > "$T/m/$id.r"
}
# SO_TELA=1: só os defeitos do módulo de tela (quando o SQL não mudou)
fila=0; lanca() { [ -n "${SO_TELA:-}" ] && [ "$2" = sql ] && return 0; ( mut "$@" ) & fila=$((fila + 1)); [ $((fila % 4)) = 0 ] && wait; return 0; }
lanca m01 sql sql S01 "return r is null;" "return true;" "permissão do projeto ignorada"
lanca m02 sql sql S06 "using (prova_eventos.aviso_pode_ordem(ordem))" "using (true)" "sinal sem RLS por projeto"
lanca m03 sql tela T05 "grant select (atividade, fase) on" "grant select on" "sinal com todas as colunas"
lanca m04 sql sql S04 "and o.tipo <> 'controle' and t.projeto" "and t.projeto" "ordem de controle vira aviso"
lanca m05 sql sql S09 "and at.em > now() - interval '24 hours'" "" "sem limite de 24 h"
lanca m06 sql sql S03 "if auth.uid() is null or not coalesce(public.sou_operador(), false) then raise" "if false then raise" "leitura sem conferir operador"
lanca m07 js tela T04 "if (!antes && !s.vistos.has(a.atividade)) novos.push(a);" "novos.push(a);" "a mesma atividade contada de novo"
lanca m08 js tela T04 "g(() => localStorage.setItem(" "g(() => void (" "fechado não é guardado"
lanca m09 js tela T06 "if (ligado) pedirTudo(s); else agendar(s);" "agendar(s, 60000);" "reconexão sem reler"
lanca m10 js tela T07 'if (m.status === "ok") pronto(true); else cair(ch);' "" "não relê quando o banco passa a ser ouvido"
lanca m11 js tela T10 "if (S !== s) return;   // saiu ou trocou de pessoa enquanto lia" "s = S;" "resposta atrasada entra na sessão de outra pessoa"
lanca m12 js tela T09 "agendar(s, T.esperas[Math.min(s.falhas, T.esperas.length) - 1]);" "" "não tenta de novo depois da falha"
lanca m13 js tela T12 "a.recebido < pedidoEm" "false" "aviso sem permissão continua na tela"
lanca m14 js tela T01 '(PTS[a.tarefa.estado_pts] || String(a.tarefa.estado_pts))' '"concluída"' "conclusão da ordem vira conclusão da tarefa"
lanca m15 js tela T08 "T.saudavel : T.semSinal" "T.saudavel : T.saudavel" "sem Realtime, espera como se estivesse ligado"
lanca m16 js tela T13 "if (a.ordem.estado !== " "if (false && a.ordem.estado !== " "esconde que a ordem já andou"
# v1 (parecer D3 sobre e1fe74c)
lanca m17 js tela T19 'if (tipo === "sessao") {' 'if (false) {' "login vencido tratado como queda de rede"
lanca m18 js tela T20 'g(() => s.aoSessaoVencida())' '0' "o Estúdio não fica sabendo do login vencido"
lanca m19 js tela T21 'if (tipo === "sem_acesso") {' 'if (false) {' "recusa de acesso tratada como queda de rede"
lanca m20 js tela T23 's.semAcesso = true; s.falhas = 0; s.avisos.clear(); s.pend.clear();' 's.semAcesso = true; s.falhas = 0;' "sem acesso, os cartões continuam na tela"
lanca m21 js tela T24 'if (novo.get(chave(a)) !== id) s.avisos.delete(id);' 'if (false) s.avisos.delete(id);' "impedimento repetido vira dois cartões"
lanca m22 js tela T22 'e.status === 403 || e.status === 404 || e.code === "42501" || e.code === "PGRST202"' 'e.status === 403 || e.code === "42501"' "leitura ausente (404) vira faixa de erro"
# v1.1 (R-1 e R-2 do parecer final do D3)
lanca m27 js tela T26 'negado ? T.raro : T.esperas' 'false ? T.raro : T.esperas' "sem o SQL, a inscrição não vai para o ritmo raro"
lanca m28 js tela T28 'if (ouvindo) falhas = 0;' 'falhas = 0;' "SUBSCRIBED zera a espera e a recusa vira uma tentativa por segundo"
lanca m29 js tela T27 'if (religar) religar();' '' "a leitura volta, mas o sinal só religa no ciclo raro"
lanca m30 js tela T29 'if (tipo === "sessao" && agora && agora !== usado)' 'if (false)' "401 do login antigo derruba a sessão nova"
lanca m31 js tela T30 'agora && agora !== usado' 'agora' "401 do login vigente não encerra a sessão"
wait; cat "$T"/m/*.r; [ -n "${SO_V1:-}" ] && : ; grep -q FALHA "$T"/m/*.r && falhas=1; [ "$(ls "$T"/m/*.r | wc -l)" = "$fila" ] || falhas=1; echo "contraprovas: $(grep -l '^ok' "$T"/m/*.r | wc -l)/$fila"
[ -n "${SO_TELA:-}" ] && return 0
# v1, banco: cada defeito plantado derruba o V correspondente
vmut() { local id=$1 arq=$2 v=$3 x=$4 y=$5 nome=$6 f=$T/m/$1.sql sq=$SQL vo=$VOLTA
  python3 -c "import sys; t=open(sys.argv[1]).read(); assert t.count(sys.argv[3])==1; open(sys.argv[2],'w').write(t.replace(sys.argv[3],sys.argv[4]))" "$arq" "$f" "$x" "$y" || { echo "FALHA $id trecho"; falhas=1; return; }
  [ "$arq" = "$SQL" ] && sq=$f || vo=$f; local o; o=$( (falhas=0; v1 "$sq" "$vo" "_$id") 2>&1 ); echo "$o" > "$T/m/$id.v1"
  if echo "$o" | grep -q "^FALHA $v"; then echo "ok    $id pego por $v: $nome"; else echo "FALHA $id passou despercebido: $nome"; echo "$o" | tail -6 | sed "s/^/    | /"; falhas=1; fi; }
vmut m23 "$SQL" V08 "with z as materialized (select distinct t.projeto from pts_hml.tarefas t) select z.projeto from z where" "select z.projeto from (select distinct t.projeto from pts_hml.tarefas t) z where" "permissão conferida por tarefa (lenta com volume)"
vmut m24 "$VOLTA" V05 "if (a->>'rls')::boolean is false then execute 'alter table prova_eventos.dev_fila disable row level security'; end if;" "execute 'alter table prova_eventos.dev_fila disable row level security';" "a volta desliga a RLS que já estava ligada"
vmut m25 "$VOLTA" V06 "if (a->>'rls')::boolean is false then" "if coalesce((a->>'rls')::boolean, false) is false then" "sem anotação, a volta desliga a RLS"
vmut m26 "$SQL" V07 "set local lock_timeout = '3s';" "set local lock_timeout = 0;" "a aplicação espera indefinidamente e segura a Central"
