#!/bin/bash
# D7 · o ritmo da Central homologado primeiro, sozinho, e o resto instalado depois sem repetir. Executa ROTEIRO-RITMO.txt como está escrito.
# Banco DESCARTÁVEL (só socket local), com o C-8 já instalado, como no HML. Bancada do D4 (8712f73) e retrato do D7 (c67812e), sem mudá-los.
# Uso: TESTS=<clone do solutions-tests> DENO=<deno> [PGBIN=<bin do PG17>] [PARTE=1|2] bash publicacao-unica-d7/testes/ritmo.sh      as duas partes são independentes; em paralelo, PORTA diferente
exec </dev/null; U=$(cd "$(dirname "$0")/.." && pwd); RAIZ_U=$(git -C "$U" rev-parse --show-toplevel); B=$(mktemp -d); chmod 755 "$B"; git -C "$RAIZ_U" worktree add -q --detach "$B/d4" 8712f73 || exit 1
eval "$(sed -n '4,14p' "$B/d4/integracao-comunicacao-d4/testes/consolidado.sh" | sed "s#\$(dirname \"\${BASH_SOURCE\[0\]}\")#$B/d4/integracao-comunicacao-d4/testes#")"   # base, ok, arq, passos, instalar, desfazer
trap 'fim_lab; git -C "$RAIZ_U" worktree remove --force "$B/d4"' EXIT
git -C "$RAIZ_U" show c67812e:reversao-conjunto-c8-d7/testes/rodar.sh > "$B/c8.sh"; eval "$(sed -n '/^NS=/p; /^retrato()/,/^conf()/p' "$B/c8.sh" | grep -v '^conf()')"   # retrato completo: funções, permissões, gatilhos, agenda, configuração e conteúdo
# o conteúdo de alertas fica fora: a Central registra ali toda mudança de política (ligar e desligar), e esse histórico não volta. RT-05 confere a contagem
eval "$(declare -f retrato | sed '1s/retrato/retrato_todo/')"; retrato() { retrato_todo $1 | grep -v '^t pts_hml.alertas '; }
C8=04cb4fb263fd772367bbe3da64041c74bc1be20a:protocolo/c8-conciliacao; F=0; PARTE=${PARTE:-12}
linhas() { grep -E '^[A-Z0-9]{2} \|' "$U/ROTEIRO-RITMO.txt" | tr -d ' '; }                                   # R1 a R4
novos() { grep -E '^[0-9]{2} \|' "$U/ROTEIRO-UNICO.txt" | tr -d ' '; }                                    # 20 a 25
resto() { { passos; novos; } | grep -vE '^0[456]\|'; }    # 01 a 25 sem 04, 05 e 06
sobe() { local n i v; while IFS='|' read -r n i v; do r=$(um $1 "$(arq $i)"); [ -z "$r" ] || { echo "$n: $r"; return; }; [ -z "${3:-}" ] || $3 $1 $n; done < <($2); }
desce() { local n i v; while IFS='|' read -r n i v; do [ "$v" != - ] || continue; r=$(um $1 "$(arq $v)"); [ -z "$r" ] || { echo "volta $n: $r"; return; }; done < <($2 | tac); }
R=ad4908c:ritmo-central/sql; J=2b9e43f:conjunto-p1-ritmo/sql
item() { $PSQL -d $1 -At -f "$(arq $2)" | awk -F'|' -v n="$3" 'index(","n",", ","$1",") {printf "%s%s", s, $NF; s=" "}'; }
conf_c8() { $PSQL -d $1 -At -f "$(arq c67812e:reversao-conjunto-c8-d7/sql/conferir_c8.sql)" | awk -F'|' '$1<8 && $3!="t"'; }
pecas() { q $1 "select p.oid::regprocedure||' '||md5(p.prosrc) from pg_proc p where p.oid in ('pts_hml.d1_no_intervalo(text,timestamptz,int)'::regprocedure,'pts_hml.d1_sessao_encerrada(text)'::regprocedure,'pts_hml.d1_vencida_ciclo()'::regprocedure,'pts_hml.d3_parada_ciclo()'::regprocedure,'pts_hml.d1_recebimento_guarda()'::regprocedure,'pts_hml.d1_conclusao_guarda()'::regprocedure,'public.pts_central(text,jsonb)'::regprocedure,'public.pts_central_d4(text,jsonb)'::regprocedure) order by 1"
  q $1 "select tgname||' '||tgenabled::text||' '||pg_get_triggerdef(oid) from pg_trigger where tgname in ('guarda_conclusao_p1','guarda_recebimento_a3') order by 1"; q $1 "select jobname||' '||schedule||' '||command from cron.job where jobname in ('pts-hml-d1-vencida','pts-hml-d3-parada') order by 1"
  q $1 "select chave||' '||valor from pts_hml.config where chave in ('d1_intervalo_por_conclusao','d1_impedida_exige_reabertura') union all select 'D3 '||pts_hml._central_politica('desenvolvedor-3')::text order by 1"; }
vigia_pecas() { d=$(diff <(echo "$HOMOLOGADO") <(pecas $1)); [ -z "$d" ] || echo "depois do passo $2 mudou: $(echo "$d" | grep '^>' | cut -c1-90)"; }
so_comentario() { diff <(retrato $1) <(retrato $2) | grep '^>' | cut -d' ' -f3- | sed -E 's/ [0-9a-f]{32}.*//'; }

git -C "$REPO" archive 0011b75 supabase | tar -x -C "$T"; git -C "$REPO" show $C8/testes/variante_hml.py > "$T/v.py"; python3 -I "$T/v.py" "$T/supabase" sql > "$T/variante.sql"; chmod a+r "$T/variante.sql"
clone h hml; um h "$T/variante.sql"; um h "$(arq $C8/sql/c8_conciliacao.sql)"; echo "PostgreSQL $(q h 'show server_version'), com o C-8"
clone r h; ok "RT-01 o ritmo entra sozinho, sem nenhum outro passo antes (R1 a R4)" "$(sobe r linhas)" ""; HOMOLOGADO=$(pecas r)
if [[ $PARTE = *1* ]]; then
ok "RT-02 as conferências antes de R1 dão t, com o C-8 inteiro" "$(item h $R/conferir.sql 1,2,3,4,5,6) $($PSQL -d h -At -f "$(arq 96d00c1:protocolo/conclusao-p1/sql/conferir_antes.sql)" | grep -E '^(função|gatilho P-1)' | grep -vc '|t|') $(conf_c8 h)" "t t t t t t 0 "
ok "RT-03 depois: ritmo ligado, D3 com 6, conjunto na agenda e o C-8 igual" "$(item r $R/conferir.sql 9,10) $(item r $J/conferir.sql 8) $(conf_c8 r)" "t t t "
ok "RT-04 nada do Maestro, da coordenação ou da conversa entra junto" "$(diff <(retrato h) <(retrato r) | grep '^>' | grep -v '^> c central_politica ' | grep -ciE 'maestro|d4_(co|ac|ds|dec|inicio)|estudio_joana|prova_eventos')" 0
clone rv r; ok "RT-05 volta de R4 a R1: o banco de antes, idêntico; ficam só dois avisos no histórico, o de ligar e o de desligar" "$(desce rv linhas; igual rv h; q rv "select count(*) filter (where tipo = 'politica_alterada') - (select $(q h "select count(*) from pts_hml.alertas")) from pts_hml.alertas")" 2
ok "RT-06 parar na hora, sem voltar: o intervalo antigo vale e ligar de novo devolve o mesmo banco" "$(clone rp r; um rp "$(arq $R/desligar.sql)"; q rp "select pts_hml.d1_no_intervalo('desenvolvedor-3', now() - interval '1 min', 30)"; um rp "$(arq $R/ligar.sql)"; igual rp r)" t
echo "  o que o bloco cria ou troca no banco:"; diff <(retrato h) <(retrato r) | grep '^>' | grep -E '^> [fgcj] ' | sed -E 's/^> /     /; s/ [0-9a-f]{32}.*//' | cut -c1-130
fi
if [[ $PARTE = *2* ]]; then
clone d r; ok "RT-07 01 a 03 e 07 a 25 entram depois, sem repetir 04, 05 e 06, com o ritmo ligado" "$(sobe d resto > "$B/x"; cat "$B/x")" ""
clone n h; ok "RT-08 dá o mesmo banco da ordem antiga com o ritmo ligado no fim" "$(instalar n; sobe n novos; um n "$(arq $R/ligar.sql)"; igual n d)" ""
clone d2 r; ok "RT-09 em nenhum passo posterior muda uma peça homologada do ritmo, a agenda ou a política do D3" "$(sobe d2 resto vigia_pecas)" ""
ok "RT-10 as conferências do D4 continuam em t (só a linha da chave de teste não dá t), e as do painel e da v31 também" "$($PSQL -d d -At -f "$P/sql/conferir_conjunto.sql" | grep -vc '|t$') $($PSQL -d d -At -f "$(arq 1e59dea:painel-operacional/sql/conferir.sql)" | awk -F'|' '$NF == "f"' | wc -l) $($PSQL -d d -At -f "$(arq 2e536f5:correcao-operacao/sql/conferir.sql)" | grep -c '|f')" "1 0 0"
retrato d > "$B/d"; ok "RT-11 repetir por engano: 05, 06, o ligar e o 04 param, e nada muda" "$(for x in $R/ritmo.sql $J/conjunto.sql $R/ligar.sql; do um d "$(arq $x)" | grep -c PARAR; done | paste -sd' '; um d "$(arq 96d00c1:protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql)" | grep -c 'P-1 NÃO INSTALADO'; diff "$B/d" <(retrato d) | head -3)" "1 1 1
1"
clone v d; ok "RT-12 volta só do resto, com o ritmo ligado: as peças do ritmo ficam como homologadas" "$(desce v resto; diff <(echo "$HOMOLOGADO") <(pecas v)) $(conf_c8 v)" " "
ok "RT-13 e o banco é o do ritmo sozinho; só muda o texto de transicao_ok, nos comentários (já conhecido, V-16 da c67812e)" "$(so_comentario r v)" "pts_hml.transicao_ok(text,text)"
ok "RT-14 depois, a volta do ritmo devolve o HML de antes, com a mesma ressalva" "$(desce v linhas; so_comentario h v)" "pts_hml.transicao_ok(text,text)"
fi
{ echo "# SHA-256 de ROTEIRO-RITMO.txt e das conferências. Conferir um: git show <commit>:<caminho> | sha256sum"
  for x in $(linhas | cut -d'|' -f2,3 | tr '|' ' ') 96d00c1:protocolo/conclusao-p1/sql/conferir_antes.sql $R/conferir.sql $J/conferir.sql c67812e:reversao-conjunto-c8-d7/sql/conferir_c8.sql; do echo "$(git -C "$RAIZ_U" show "$x" | sha256sum | cut -c1-64)  $x"; done; } > "$B/hashes"
[ -z "${GERAR:-}" ] || cp "$B/hashes" "$U/HASHES-RITMO.txt"
ok "RT-15 HASHES-RITMO.txt corresponde ao git, e os quatro arquivos são os do parecer do D3" "$(diff "$B/hashes" "$U/HASHES-RITMO.txt" | head -3; for h in 60c0ccda32f087e231419f8ffaa0fe3aeb121373ebccde145b8c08bab85e3c7a 785efd0b435c4eb43c5b2db0a77a2fb667667bb7fafadc81a398f4d4f1cc8889 752dad3eb05bf6116deceae60097dcca2469dee7ea3f655ba8975bd2f5b7b29e 767a8c4f3eed637acc62bf59fc37c111e67d03626b54255fe7c903d334db73fd; do grep -c "^$h" "$B/hashes"; done | paste -sd' ')" "1 1 1 1"
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
