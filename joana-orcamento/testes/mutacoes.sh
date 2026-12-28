#!/bin/bash
# Defeitos plantados no pacote: cada um tem de ser pego pelo teste indicado. bash joana-orcamento/testes/mutacoes.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export LD PSQL
python3 -I - "$OP/sql" "$LD" > "$LD/lista" <<'P'
import sys,os,shutil
Q,D=sys.argv[1:]; s0=open(Q+"/instalar.sql").read()
M=[("bloqueio do dia continua consumindo a espera como falha técnica","if p->>'motivo' = 'teto diário' and _orc_esperar(prot, sq) then","if false then","OR-05"),
("a trava não confere o saldo do dia","    if _orc_sem_saldo() then perform","    if false then perform","OR-02"),
("tentativa técnica não é devolvida","greatest(1, tentativas - 1)","tentativas","OR-05"),
("chamada atrasada fura a espera","    if c.orc_desde is not null then return","    if false then return","OR-03"),
("retoma sem conferir o saldo","and not _orc_sem_saldo()\n","\n","OR-02"),
("teto ilegível libera","::numeric, true) $$;   -- teto","::numeric, false) $$;   -- teto","OR-04"),
("retoma todas de uma vez","esp := esp - 1; exit;","esp := esp - 1;","OR-06"),
("não espera a que está em curso","     and not exists (select 1 from chamadas x where","     and not exists (select 1 from chamadas x where false and","OR-06"),
("retoma a mais antiga da conversa primeiro","y.seq_origem > w.seq_origem","y.seq_origem < w.seq_origem","OR-07"),
("veto posterior ignorado","if v is not null or exists (select 1 from intencoes","if false or exists (select 1 from intencoes","OR-07"),
("vetada é repassada ao ChatGPT"," or c.orc_encerrada_em is not null)'",")'","OR-07"),
("mensagem posterior sem leitura ignorada","v := case when enc then _enc_nao_lida(c.protocolo, c.seq_origem) end;","v := null;","OR-08"),
("C-1: volta a barrar só os comandos conhecidos","not coalesce(_orc_inofensiva(ev.texto), false) then","(_enc_comando(ev.texto) or _enc_confirma(ev.texto) or _enc_norm(ev.texto) ~ '\\y(?:encaminh|prossig|retom|continu|mand|envi|pass|repass)') then","OR-14"),
("C-1: pergunta com verbo de ação passa por inofensiva","          and n !~ '","          or n ~ 'nunca' and n !~ '","OR-15"),
("prazo técnico contado da mensagem, não da retomada","$b$greatest(c.em, c.orc_retomada_em) <","$b$c.em <","OR-09"),
("ignora quem está nas mãos do ChatGPT","      continue when _orc_em_outra_mao(c.protocolo, c.seq_origem);","","OR-10"),
("lida tecnicamente conta como resolvida para sempre","interval '30 minutes'","interval '30 days'","OR-10"),
("respondida durante a espera não encerra","    if _respondida(c.protocolo, c.seq_origem) then update","    if false then update","OR-10"),
("espera sem fim","< clock_timestamp() - interval '48 hours'","< clock_timestamp() - interval '4800 hours'","OR-11"),
("teto total sem aviso","      perform _orc_avisar(prot, sq, 'total');\n","","OR-11"),
("aviso muda a situação do pedido"," and not e.dados ? 'aviso_orcamento'","","OR-02"),
("recebida tecnicamente vira respondida","coalesce(rc.situacao = 'respondida', false)","rc.confirmado_em is not null","OR-02"),
("ChatGPT deixa de poder responder na espera","and (c.orc_desde is null or c.concluida_em is not null","and (true or c.concluida_em is not null","OR-02"),
("funções abertas a todos","revoke all on function joana_memoria._orc_sem_saldo()","revoke all on function pg_catalog.now(), joana_memoria._orc_sem_saldo()" ,"")][:-1]
for i,(t,a,b,q) in enumerate(M):
    d=f"{D}/m{i}/osql"; shutil.copytree(Q,d); assert s0.count(a)==1,(t,s0.count(a)); open(d+"/instalar.sql","w").write(s0.replace(a,b)); print(f"{i}|{t}|{q}")
d=f"{D}/m{len(M)}/osql"; shutil.copytree(Q,d); i=s0.index("revoke all on function joana_memoria._orc_sem_saldo()"); j=s0.index("\n",i); open(d+"/instalar.sql","w").write(s0[:i]+s0[j:]); print(f"{len(M)}|funções abertas a todos|OR-13")
P
[ -s "$LD/lista" ] || exit 1; chmod -R a+rX "$LD"
um() { IFS='|' read -r i n t <<< "$1"; $PSQL -q -c "create database orc_m$i template lab" 2>/dev/null || { sleep 1; $PSQL -q -c "create database orc_m$i template lab"; }; $PSQL -d orc_m$i -q -v ON_ERROR_STOP=1 -f "$LD/m$i/osql/instalar.sql" > "$LD/m$i.inst" 2>&1 || { echo "? $n: não instalou: $(grep -m1 ERROR "$LD/m$i.inst")"; return; }
  MOLDE_ORC=orc_m$i node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$t" "$OQ/orcamento.test.mjs" > "$LD/m$i.out" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ $t" "$LD/m$i.out" && grep -q AssertionError "$LD/m$i.out" && echo "✔ $n: pego por $t" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {} < <(grep -E "${SO:-.}" "$LD/lista") | sort -k2 | tee "$LD/res"; echo "defeitos: $(grep -c '^✔' "$LD/res") pegos, $(grep -cE '^(✖|[?])' "$LD/res") não pegos"; ! grep -qE '^(✖|[?])' "$LD/res"
