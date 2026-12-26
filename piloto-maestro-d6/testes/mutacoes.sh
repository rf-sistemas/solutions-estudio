#!/bin/bash
# D6 · contraprova: cada defeito entra numa CÓPIA (código) ou no banco descartável (SQL) e o caso indicado TEM de reprovar. Uso: SCRIPT=mutacoes bash piloto-maestro-d6/rodar.sh
export PORTA=${PORTA:-56241}; source adaptadores-d4-d8/testes/base.sh; set +e; export D7_CONTINUO=1
# nome|caso|onde (S função do banco · C ponte e cliente)|função ou arquivo|de|para   (¦ separa trocas: a recusa de duas sessões tem três camadas, e só sem as três o defeito aparece)
cat > "$TMP/mut.txt" <<'M'
duas sessões recebem a mesma ordem|PM-02|S|public.pts_d4_acionamento(text,jsonb)|if e.estado = 'em_curso' then¦if e.estado <> 'aguardando' or o.estado <> 'acionada' then¦if exists (select 1 from pts_hml.d4_ac_execucoes e4|if false then¦if false then¦if false and exists (select 1 from pts_hml.d4_ac_execucoes e4
um agente alcança a ordem do outro|PM-13|S|public.pts_d4_acionamento(text,jsonb)|on cc.agente = o3.para and cc.emissor = p->>'emissor' join pts_hml.emissores em on em.id = cc.emissor and em.ativo|on cc.agente = o3.para join pts_hml.emissores em on em.id = cc.emissor
o cancelamento não para a sessão|PM-10|S|public.pts_d4_acionamento(text,jsonb)|if o.estado = 'cancelada' then return jsonb_build_object('status',410|if false then return jsonb_build_object('status',410
sessão antiga continua valendo depois da queda|PM-05|S|public.pts_d4_acionamento(text,jsonb)|or e.sessao is distinct from p->>'sessao' or e.geracao is distinct from (p->>'geracao')::int then|then
a janela não fecha quando a quantidade acaba|PM-16|S|public.pts_central_janela(text,jsonb)|if n = 0 then feitas|if false then feitas
a janela fecha no meio do trabalho|PM-17|S|public.pts_central_janela(text,jsonb)|o2.estado in ('acionada','recebida','em_execucao')|o2.estado in ('nenhum')
a janela não fecha no fim do prazo|PM-19|S|public.pts_central_janela(text,jsonb)|if j.fim <= now() then feitas|if false then feitas
a janela fecha e deixa o canal ligado|PM-16|S|pts_hml.janela_fechar(bigint,text)|ativo = |ativo = true or 
a ponte recebe sem conferir a assinatura|PM-03|C|execucao-core.mjs|if (!v.ok) return|if (false) return
o cliente não obedece ao cancelamento|PM-10|C|central.mjs|[403, 404, 409, 410, 423].includes(r.status)|[403, 404, 409, 423].includes(r.status)
a sessão vai em claro no pedido da chave|PM-14|C|central.mjs|{ acao: "chave_pedido" }|{ acao: "chave_pedido", sessao: SESSAO }
o cliente conclui sem ver o ramo no GitHub|PM-06|C|central.mjs|if (cmd === "concluir" && !tem) sair|if (!tem) commit = "a".repeat(40); if (false) sair
M
um() { local i=$1 l nome caso onde d; l=$(sed -n "${i}p" "$TMP/mut.txt"); IFS='|' read -r nome caso onde _ <<<"$l"; d=$TMP/m$i; cp -r "$D7_CODIGO" "$d-c"
  if [ "$onde" = S ]; then $PSQL -d d7base -At -c "select pg_get_functiondef('$(cut -d'|' -f4 <<<"$l")'::regprocedure)" > "$d.sql"; else : > "$d.sql"; fi
  python3 -I - "$l" "$d" <<'P' || { echo "✖ não entrou: $nome"; return; }
import sys,pathlib
n,c,onde,arq,a,b=sys.argv[1].split('|'); f=pathlib.Path(sys.argv[2]+'.sql') if onde=='S' else pathlib.Path(sys.argv[2]+'-c/ponte/v2/'+arq); t=f.read_text()
for x,y in zip(a.split('¦'),b.split('¦'),strict=True):
    if t.count(x)!=1: sys.exit(f"{n}: {t.count(x)} ocorrências de {x}")
    t=t.replace(x,y)
f.write_text(t+(';' if onde=='S' else ''))
P
  D7_CODIGO=$d-c PM_MUT=$([ "$onde" = S ] && echo "$d.sql") node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$caso" piloto-maestro-d6/testes/piloto.test.mjs > "$d.txt" 2>&1
  if grep -q "^✖ $caso" "$d.txt" && grep -q 'ERR_ASSERTION' "$d.txt"; then echo "✔ $caso reprova: $nome"; elif grep -q "^✖ $caso" "$d.txt"; then echo "✖ $caso caiu por outro motivo: $nome: $(grep -m1 -i 'error' "$d.txt")"; else echo "✖ $caso PASSOU com o defeito: $nome"; fi; }
[ -z "${SO:-}" ] || { grep -E "$SO" "$TMP/mut.txt" > "$TMP/x"; mv "$TMP/x" "$TMP/mut.txt"; }
n=$(wc -l < "$TMP/mut.txt"); for i in $(seq 1 $n); do um $i > "$TMP/mr$i" 2>&1 & [ $(jobs -rp | wc -l) -ge ${PARTES:-4} ] && wait -n; done; wait; cat "$TMP"/mr* | sort -k2; k=$(cat "$TMP"/mr* | grep -c '^✔'); echo "defeitos plantados pegos: $k de $n"; [ "$k" = "$n" ]
