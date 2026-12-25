#!/bin/bash
# Uso: DENO=caminho bash integracao-comunicacao-d4/testes/consolidado.sh      cerca de 1 min. Só a compatibilidade de 43364dd com 95f4e26.
# Executa ROTEIRO-CONJUNTO.txt como está escrito. GERAR=1 regrava HASHES-CONJUNTO.txt e sql/conferir_conjunto.sql (sem GERAR, confere).
SO_JUNTO=1 source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; set +e; F=0; export DENO=${DENO:-deno}; P="$REPO/integracao-comunicacao-d4"; ANTES=3e2fb8c6820492bcc00e24ffa8076c37139af329
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:700}'"; F=1; fi; }
arq() { [ "$1" = CHAVE ] && { echo "$CD/chave-teste.sql"; return; }; local d="$T/rot/${1%%:*}/${1#*:}"; [ -f "$d" ] || { mkdir -p "$(dirname "$d")"; git -C "$REPO" show "$1" > "$d"; chmod -R a+rX "$T/rot"; }; echo "$d"; }
passos() { grep -E '^[0-9]{2} \|' "$P/ROTEIRO-CONJUNTO.txt" | tr -d ' '; }
instalar() { local n i v; while IFS='|' read -r n i v; do [ "$n" -ge "${2:-01}" ] && [ "$n" -le "${3:-19}" ] || continue; um $1 "$(arq $i)" || return; done < <(passos); }         # banco [de] [até]
desfazer() { local n i v; while IFS='|' read -r n i v; do [ "$n" -ge "${2:-01}" ] && [ "$n" -le "${3:-19}" ] && [ "$v" != - ] || continue; um $1 "$(arq $v)" || return; done < <(passos | tac); }
funcoes() { q $1 "select p.oid::regprocedure||' '||md5(p.prosrc)||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana','prova_eventos','joana_memoria') and p.prokind='f' order by 1"; }
retrato() { funcoes $1; q $1 "select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; q $1 "select conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint order by 1"
  q $1 "select c.oid::regclass||' '||c.relrowsecurity||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('pts_hml','public','estudio_joana','prova_eventos','joana_memoria') order by 1"; q $1 "select chave||' '||valor from pts_hml.config order by 1"; }
igual() { diff <(retrato $1) <(retrato $2) | head -5; }
l13() { q $1 "$(sed '/^--/d; s/;$//' "$(arq 95f4e26:coordenacao-d4/sql/conferir-antes.sql)")" | grep '^13|' | cut -d'|' -f3; }

echo "== roteiro"
ok "C-01 linha 13 da conferência antes de instalar" "$(l13 hml)" t
clone r1 hml; ok "C-02 os 19 passos entram na ordem escrita" "$(instalar r1)" ""; ok "C-03 linha 13 depois de instalar" "$(l13 r1)" t
clone r2 hml; ok "C-04 coordenação antes da comunicação (04 a 18, depois 01 a 03 e 19): o mesmo banco" "$(instalar r2 04 18; instalar r2 01 03; instalar r2 19 19; igual r1 r2)" ""
clone r3 r1; ok "C-05 os 19 passos voltam de baixo para cima: o HML relatado, idêntico" "$(desfazer r3; igual r3 hml)" ""
echo "== o que mudou de 3e2fb8c para 95f4e26, com a comunicação e os ajustes instalados (base para reaproveitar as evidências de 43364dd)"
antiga() { local n i v; while IFS='|' read -r n i v; do um $1 "$(arq ${i/95f4e26:/$ANTES:})" || return; done < <(passos); }
clone a1 hml; antiga a1; d=$(diff <(retrato a1) <(retrato r1) | grep '^>' | sed -E 's/^> //; s/ [0-9a-f]{32}.*//'); ok "C-06 só uma função fica diferente no banco: a do dia inteiro" "$d" "pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis,timestamp with time zone)"
echo "== ajustes de 43364dd × trava de versões"
AC=95f4e26:acionamento-d4/sql/d4_acionamento.sql KO=95f4e26:coordenacao-d4/sql/d4_coordenacao.sql A2=43364dd:integracao-comunicacao-d4/sql/ajuste_coordenacao.sql
clone b1 r1; ok "C-07 reaplicar o acionamento com os ajustes instalados é aceito e não muda nada" "$(um b1 "$(arq $AC)"; igual b1 r1)" ""
ok "C-08 reaplicar a coordenação é aceito, desfaz só o ajuste dela, e aplicá-lo de novo recompõe" "$(um b1 "$(arq $KO)"; diff <(retrato b1) <(retrato r1) | grep -c '^>'; um b1 "$(arq $A2)"; igual b1 r1)" 1
clone b2 a1; ok "C-09 da 3e2fb8c com ajustes para a 95f4e26, por cima (07, 12 e 18): aceito, e fica igual à instalação nova" "$(um b2 "$(arq $AC)"; um b2 "$(arq $KO)"; um b2 "$(arq $A2)"; igual b2 r1)" ""
VELHA=25bf7d2; clone b3 hml; instalar b3 01 06; um b3 "$(arq $VELHA:acionamento-d4/sql/d4_acionamento.sql)"; instalar b3 08 11; um b3 "$(arq $VELHA:coordenacao-d4/sql/d4_coordenacao.sql)"; um b3 "$(arq $A2)"
ok "C-10 par anterior ao R1-A (25bf7d2) com ajuste: a linha 13 acusa" "$(l13 b3)" f; clone b4 b3; ok "C-11 os dois arquivos novos por cima são recusados e nada muda" "$(um b4 "$(arq $AC)" | grep -c INCOMPAT; um b4 "$(arq $KO)" | grep -c INCOMPAT; igual b4 b3)" "$(printf '1\n1')"
ok "C-12 caminho certo: volta do ajuste e da coordenação, e os passos 07 a 19: igual à instalação nova" "$(desfazer b3 18 18; desfazer b3 12 12; instalar b3 07 07; instalar b3 12 19; igual b3 r1)" ""
clone b5 r1; ok "C-13 voltas próprias do dia inteiro e do R1-A com os ajustes: entram, e a linha 13 segue t" "$(um b5 "$(arq 95f4e26:acionamento-d4/sql/dia_inteiro_volta.sql)"; um b5 "$(arq 95f4e26:acionamento-d4/sql/r1a_credencial_volta.sql)"; l13 b5)" t

echo "== CN-1: trocar o ajuste da comunicação de 43364dd pelo novo"
V1=43364dd:integracao-comunicacao-d4/sql/ajuste_comunicacao; N1=$(passos | awk -F'|' '$1 == "03" {print $2}'); NV=$(passos | awk -F'|' '$1 == "03" {print $3}')
clone c1 hml; instalar c1 01 02; um c1 "$(arq $V1.sql)"; instalar c1 04 19; clone c2 c1; ok "C-21 por cima do antigo, o novo e a volta nova são recusados e nada muda" "$(um c2 "$(arq $N1)" | grep -c 'âncora não encontrada'; um c2 "$(arq $NV)" | grep -c 'trecho não encontrado'; igual c2 c1)" "$(printf '1\n1')"
ok "C-22 caminho certo: volta de 43364dd e o passo 03 novo, sem mexer no resto: igual à instalação nova" "$(um c1 "$(arq ${V1}_volta.sql)"; um c1 "$(arq $N1)"; igual c1 r1)" ""

echo "== hashes"
git -C "$REPO" show 95f4e26:custodia/sql/gerar-chave-banco.mjs > "$T/s/gerar.mjs"
extras="22f6d1d:protocolo/despertar-joana-v031/sql/conferir_antes.sql f7c38a9:comunicacao-continua-d4/sql/conferir_antes.sql 96d00c1:protocolo/conclusao-p1/sql/conferir_antes.sql ad4908c:ritmo-central/sql/conferir.sql 2b9e43f:conjunto-p1-ritmo/sql/conferir.sql
 95f4e26:coordenacao-d4/sql/conferir-antes.sql c67812e:reversao-conjunto-c8-d7/sql/conferir_c8.sql 167d0592:operacional-joana/sql/conferir.sql 167d0592:resposta-vinculada/sql/conferir.sql ad4908c:ritmo-central/sql/ligar.sql ad4908c:ritmo-central/sql/desligar.sql f7c38a9:comunicacao-continua-d4/sql/ligar.sql
 95f4e26:acionamento-d4/sql/dia_inteiro_volta.sql 95f4e26:acionamento-d4/sql/r1a_credencial_volta.sql 95f4e26:custodia/sql/gerar-chave-banco.mjs 167d0592:resposta-vinculada/implantacao/mcp-estudio-entrada.ts 167d0592:protocolo/joana-integral/v18/mcp-estudio-v28/index.ts"
soma() { echo "$(git -C "$REPO" show "$1" | sha256sum | cut -c1-64)  $1"; }
{ echo "# SHA-256 dos arquivos de ROTEIRO-CONJUNTO.txt (D4, 25/12/2026). Gerado por testes/consolidado.sh. Conferir um: git show <commit>:<caminho> | sha256sum"
  echo "# Coordenação: 95f4e26. Vale no lugar da lista feita para a 3e2fb8c pelo D3 (solutions-tests@778992e), que não foi alterada."; echo "# --- passos, ida e volta"
  passos | while IFS='|' read -r n i v; do [ "$i" = CHAVE ] || soma "$i"; [ "$v" = - ] || soma "$v"; done; echo "# --- conferências, ligar, desligar, voltas parciais e Edge"; for x in $extras; do soma $x; done; } > "$T/hashes"
# conferência do banco: o texto (prosrc) de cada função que o conjunto cria ou muda; a da chave pública depende da chave real: vai na linha do passo 13
IMP=$(git -C "$REPO" show 95f4e26:custodia/renato-passkey.json > "$T/s/renato.json"; node "$T/s/gerar.mjs" "$T/s/renato.json" | tee "$T/s/renato.sql" | head -1 | grep -oE '[0-9a-f]{32}'); chmod a+r "$T/s/renato.sql"   # chave PÚBLICA, já no repositório
mud=$(comm -13 <(funcoes hml | sort) <(funcoes r1 | sort) | grep -vF 'd1_chave_renato()')
{ echo "-- SÓ LEITURA. Rodar DEPOIS dos 19 passos de ROTEIRO-CONJUNTO.txt: todas as linhas têm de vir \"t\". Gerado por testes/consolidado.sh."
  echo "-- Compara o MD5 do texto de cada função criada ou mudada pelo conjunto com o do laboratório. \"f\" = versão diferente: parar e comparar, não ligar."
  echo "-- Passo 13 (RT-A): a linha da chave da passkey mostra a impressão RECALCULADA da chave que está no banco. \"t\" = é a de custodia/renato-passkey.json (95f4e26);"
  echo "-- vazio = há chave, mas é outra: parar; \"f\" = passo 13 não aplicado, ou a impressão escrita não é a da chave. Conferir também com a registrada pelo Renato."
  echo "select f.assinatura, coalesce(md5(p.prosrc) = f.md5, false) ok from (values"; echo "$mud" | sed -E "s/^(.*) ([0-9a-f]{32}) .*$/  ('\1', '\2'),/" | sed '$ s/,$//'; echo ") f(assinatura, md5) left join pg_proc p on p.oid = to_regprocedure(f.assinatura)"
  sed "s/__IMPRESSAO__/$IMP/g" <<'SQL'
union all
select 'passo 13 · chave da passkey: ' || case when j is null then 'AUSENTE' when real is distinct from j->>'impressao' then 'impressão escrita ' || coalesce(j->>'impressao', 'nenhuma') || ', mas a da chave é ' || real
         when real = '__IMPRESSAO__' then 'impressão ' || real else 'OUTRA CHAVE, impressão ' || real || ' (esperada __IMPRESSAO__)' end,
       case when j is null or real is distinct from j->>'impressao' then false when real = '__IMPRESSAO__' then true end
  from (select j, left(encode(sha256(decode('3059301306072a8648ce3d020106082a8648ce3d03010703420004' || (   -- a chave P-256 no formato público (SPKI): cabeçalho fixo + x + y
          select string_agg(lpad(to_hex(mod(div((j->>c)::numeric, power(65536::numeric, i)), 65536)::int), 4, '0'), '' order by c, i desc)
            from unnest(array['qx', 'qy']) c, generate_series(0, 15) i), 'hex')), 'hex'), 32) real
          from (select (select (regexp_match(prosrc, '\{.*\}'))[1]::jsonb from pg_proc where oid = to_regprocedure('pts_hml.d1_chave_renato()')) j) k) z
SQL
  echo "order by 2, 1;"; } > "$T/conferir.sql"
[ -z "${GERAR:-}" ] || { cp "$T/hashes" "$P/HASHES-CONJUNTO.txt"; cp "$T/conferir.sql" "$P/sql/conferir_conjunto.sql"; }
ok "C-14 HASHES-CONJUNTO.txt corresponde ao roteiro e ao git" "$(diff "$T/hashes" "$P/HASHES-CONJUNTO.txt" | head -3)" ""; ok "C-15 conferir_conjunto.sql corresponde ao conjunto instalado" "$(diff "$T/conferir.sql" "$P/sql/conferir_conjunto.sql" | head -3)" ""
conta() { $PSQL -d $1 -At -f "$P/sql/conferir_conjunto.sql" | grep -c "|$2\$"; }
ok "C-16 $(echo "$mud" | wc -l) funções conferidas: todas t no conjunto; com o par 3e2fb8c, só a do dia inteiro vem f" "$(conta r1 f) $(conta a1 f)" "0 1"
chave() { $PSQL -d $1 -At -f "$P/sql/conferir_conjunto.sql" | grep '^passo 13' | cut -c30-; }; TST=$(head -1 "$CD/chave-teste.sql" | grep -oE '[0-9a-f]{32}')
clone k1 r1; um k1 "$T/s/renato.sql"; ok "C-17 RT-A: com a chave pública do Renato, t e a impressão dela" "$(chave k1)" " impressão $IMP|t"; ok "C-18 RT-A: com a chave de teste, avisa que é outra e não dá t" "$(chave r1)" " OUTRA CHAVE, impressão $TST (esperada $IMP)|"
clone k2 hml; instalar k2 01 12; instalar k2 14 19; ok "C-19 RT-A: passo 13 pulado é acusado" "$(chave k2)" " AUSENTE|f"
sed "s/\"impressao\":\"$TST\"/\"impressao\":\"$IMP\"/" "$CD/chave-teste.sql" > "$T/s/falsa.sql"; chmod a+r "$T/s/falsa.sql"; clone k3 r1; um k3 "$T/s/falsa.sql"; ok "C-20 RT-A: chave trocada com a impressão do Renato escrita por cima é acusada" "$(chave k3)" " impressão escrita $IMP, mas a da chave é $TST|f"

echo "== comportamento, só o que toca a coordenação nova"
pids=(); for k in 0 1 2; do (cd "$T/coord" && MODELO=junto PARTES=3 PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=tap --test-name-pattern='IC-(08|09|10|11|16|17|18|21|22|23|24)' "$P/testes/integracao.test.mjs" > "$T/r.$k" 2>&1) & pids+=($!); done; wait "${pids[@]}"
cat "$T"/r.[0-2] | grep -E '^(not )?ok [0-9]+ - IC-' | sed -E 's/^not ok [0-9]+ -/✖/; s/^ok [0-9]+ -/✔/' | sort -k2 | tee "$T/p"; ok "casos" "$(grep -c '^✔' "$T/p")" 11; grep -q '^✖' "$T/p" && grep -hE -A8 '^  error:' "$T"/r.[0-2] | cut -c1-300
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
