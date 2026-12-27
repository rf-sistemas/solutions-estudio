#!/bin/bash
# defeitos plantados no delta do banco e no encaixe da função: cada um tem de ser pego pelo teste indicado
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export AQ2 X BD V24 D2P
python3 -I - "$X/d2_d2_integracao.sql" "$D2P/funcao" "$X" > "$X/lista" <<'P'
import sys,os,shutil
s=open(sys.argv[1]).read(); f=sys.argv[2]; d=sys.argv[3]
M=[("correção do D3 vai ao D1","'para', i.executor, 'tipo', 'executar', 'finalidade'","'para', 'dev1-claude', 'tipo', 'executar', 'finalidade'",1,"^D2-01"),
("tarefa criada em nome do D1","'executor', i.executor, 'revisor'","'executor', 'dev1-claude', 'revisor'",1,"^D2-01"),
("janela do D1 serve ao D2","agentes ? ex order","agentes ? 'dev1-claude' order",1,"^D2-17"),
("fila do D3 ignora o D2","x.agente in ('dev1-claude', 'desenvolvedor-2') else","x.agente in ('dev1-claude') else",1,"^D2-16"),
("ligação não conferida","if ex = 'desenvolvedor-2' and not joana_memoria._d2_ligado() then","if false then",1,"^D2-04"),
("executor pode mudar depois","new.projeto, new.executor, new.texto_sha256","new.projeto, old.executor, new.texto_sha256",1,"^D2-06"),
("trabalho do D2 abre janela do D1"," and i.executor = $2)$q$"," and $2 is not null)$q$",1,"^D2-09"),
("correção do D2 abre janela do D1","where i.id = x.intencao) = $2)$q$","where i.id = x.intencao) is not null and $2 is not null)$q$",1,"^D2-16"),
("ordem vencida do D2 prende o agente","x.para in ('dev1-claude', 'desenvolvedor-2') and x.tipo <> 'controle'","x.para in ('dev1-claude') and x.tipo <> 'controle'",1,"^D2-11"),
("menção ao D2 vira destino","select case when not joana_memoria._enc_comando(t) and joana_memoria._enc_comando(joana_memoria._enc_lido(t))","select case when joana_memoria._enc_norm(t) ~ 'd2'",1,"^D2-05"),
("nasce ligado","values ('d2_executor', 'false'","values ('d2_executor', 'true'",1,"^D2-04"),
("pergunta sobre o D2 segura o ciclo","case when p_executor = 'desenvolvedor-2' then regexp_replace","case when false then regexp_replace",1,"^D2-07"),
("auxiliar aberta a todos","revoke all on function joana_memoria._dev(text)","revoke all on function joana_memoria._enc_executor(text)",1,"^D2-13"),
("limite do D2 não conferido","if coalesce((sd->>'saldo_24h')::int, 0) <= 0 then","if false then",1,"^D2-23"),
("sem leitura do saldo passa","coalesce((sd->>'saldo_24h')::int, 0) <= 0","(sd->>'saldo_24h')::int <= 0",1,"^D2-23"),
("cota do D1 barra o D2","if ex = 'dev1-claude' and n >=","if n >=",1,"^D2-22"),
("pedido ao D2 gasta a cota do D1","and y.tarefa is not null and y.executor = 'dev1-claude'","and y.tarefa is not null",1,"^D2-22"),
("correção do D2 usa o saldo do D1","c := pts_hml._central_saldo(novo->>'para');","c := pts_hml._central_saldo('dev1-claude');",1,"^D2-23"),
("botão antigo troca a credencial em uso","if p_emissor = 'd2-hml' and (select ativo","if false and (select ativo",1,"^D2-24")]
n=0
for (t,a,b,k,q) in M:
    assert s.count(a)==k,(t,s.count(a)); open(f"{d}/mut{n}.sql","w").write(s.replace(a,b)); print(f"{n}|sql|{t}|{q}"); n+=1
e=open(f+"/encaixar.mjs").read(); g=open(f+"/destino.mjs").read()
J=[("a função pergunta 'Encaminho ao D1?' a pedido do D2","e","if (d2 && x.confirmar) x =","if (false) x =","^D2-05"),
("recibo diz D1","g",'(doD2(i) ? "D2" : "D1")','"D1"',"^D2-01"),
("autorização assina o texto trocado","e",'autorizacao("comando", msg.seq, original)','autorizacao("comando", msg.seq, texto)',"^D2-01"),
("afirmação falsa sobre o D2 passa","e",'const c = citado(texto); if (c === texto)','const c = texto; if (c === texto)',"^D2-15"),
("veto falando do D2 não é lido","g",'export const citado = (t) => String(t ?? "").replace(CITA, "D1");','export const citado = (t) => String(t ?? "");',"^D2-17"),
("emissor do ciclo não conhece o D2","e",', "desenvolvedor-2": { tipo: "executar"',', "desenvolvedor-9": { tipo: "executar"',"^D2-01"),
("v24: missão endereçada ao D2 vai ao D1","e",'if (d2 && classe !== "acao" && pareceMissao(texto)) {','if (false) {',"^D2-19"),
("v24: missão que cita o D2 assina o texto trocado","e",'["sha256: await sha(texto) }", "sha256: await sha(original) }", 2]','["sha256: await sha(texto) }", "sha256: await sha(texto) }", 2]',"^D2-19")]
for (t,w,a,b,q) in J:
    x=e if w=="e" else g; assert x.count(a)==1,(t,x.count(a)); p=f"{d}/mf{n}"; os.mkdir(p)
    open(p+"/encaixar.mjs","w").write(e.replace(a,b) if w=="e" else e); shutil.copy(f+"/base.SHA256SUMS",p); open(p+"/destino.mjs","w").write(g.replace(a,b) if w=="g" else g); print(f"{n}|js|{t}|{q}"); n+=1
P
[ -s "$X/lista" ] || exit 1; chmod -R a+rX "$X"
um() { IFS='|' read -r i k n t <<< "$1"; m=d2
  if [ $k = sql ]; then m=d2_m$i; $PSQL -q -c "create database $m template d2_antes" || return; $PSQL -d $m -q -v ON_ERROR_STOP=1 -f "$X/mut$i.sql" > /dev/null 2>&1 || { echo "✔ $n: nem instala"; return; }
  else node "$X/mf$i/encaixar.mjs" "$V24" "$BD/fm$i" > /dev/null || { echo "? $n"; return; }; chmod -R a+rX "$BD/fm$i"; export FUNCAO="file://$BD/fm$i/" FUNCAO_RN="file://$BD/fm$i/"; fi
  MOLDE_D2=$m node --test --experimental-strip-types --no-warnings --test-name-pattern="$t" "$AQ2/d2.test.mjs" > "$X/mut$i.out" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || echo "✔ $n: pego por ${t#^}"; }; export -f um
xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {} < <(grep -E "${SO:-.}" "$X/lista") | sort -k2 | tee "$X/r"; echo "defeitos: $(grep -c '^✔' "$X/r") pegos, $(grep -c '^✖' "$X/r") não pegos"; ! grep -q '^[✖?]' "$X/r"
