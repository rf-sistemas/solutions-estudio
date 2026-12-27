#!/bin/bash
# Defeitos plantados na JUNÇÃO das duas entregas: cada um tem de ser pego pelo teste indicado. bash integracao-d2/laboratorio/mutacoes.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export LQ LD LR LP
python3 -I - "$LR" "$LD" > "$LD/lista" <<'P'
import sys,os,shutil
R,D=sys.argv[1:]
M=[("selo com o nome do agente, como era antes","executar.mjs","emissor: c.emissor || c.agente","emissor: c.agente","^LI-01"),
("reserva perguntada à Central com a credencial de quem pede","executar.mjs","apiDe: (a) => cliente(de(a))","apiDe: () => cliente(de('dev1-claude'))","^RE-02"),
("sessão do 'reservar' não vai no pedido","sessao.mjs",'"iniciar", "reservar"].includes','"iniciar"].includes',"^LI-01"),
("conclusão sem conferir a reserva","executar.mjs",'if (p.fase === "conclusao" && x.modo !== "desligado")',"if (false)","^LI-04"),
("sessão nova não vira dona da ordem retomada (C5)","executar.mjs",'const toma = x.modo !== "desligado" && await',"const toma = false && await","^LI-07"),
("limpeza segue link (C4)","recursos.mjs",'if (!s.isDirectory()) throw',"if (false) throw","^LI-06"),
("reserva não sai na conclusão","executar.mjs",'["conclusao", "impedimento"].includes(p.fase)) resultado.reserva_solta','[].includes(p.fase)) resultado.reserva_solta',"^LI-01"),
("identidade desligada continua valendo","executar.mjs","if (c.ativa === false) throw","if (false) throw","^RE-04"),
("nasce exigindo","recursos-modo.json",'"desligado"','"exigir"',"^LI-08"),
("workflow sem o token do D2","yml","          PTS_D2_TOKEN: ${{ secrets.PTS_D2_TOKEN }}\n","","^RE-09"),
("workflow sem a chave das reservas","yml","          PONTE_RESERVAS_HMAC: ${{ secrets.PONTE_RESERVAS_HMAC }}\n","","^LI-04"),
("workflow não leva a pasta de reservas","yml","then git add -A ponte/reservas; fi","then :; fi","^LI-01"),
("ligar não ativa o emissor d2-hml","ligar.sql","update pts_hml.emissores set token_sha256 = s, ativo = true","update pts_hml.emissores set token_sha256 = s, ativo = false","^LI-01"),
("desligar deixa o emissor ativo","desligar.sql","update pts_hml.emissores set ativo = false","update pts_hml.emissores set ativo = true","^RE-02"),
("volta deixa resto no banco","d2_integracao_volta.sql","alter table joana_memoria.intencoes drop column executor;","","^RE-08")]
for i,(t,f,a,b,q) in enumerate(M):
    d=f"{D}/m{i}"; shutil.copytree(R+"/ponte/v2",d+"/v2"); shutil.copytree(D+"/sql",d+"/sql"); shutil.copy(R+"/.github/workflows/ponte-agentes.yml",d+"/yml")
    p=f"{d}/yml" if f=="yml" else f"{d}/sql/{f}" if f.endswith(".sql") else f"{d}/v2/{f}"; s=open(p).read(); assert s.count(a)==1,(t,s.count(a)); open(p,"w").write(s.replace(a,b)); print(f"{i}|{t}|{q}")
P
[ -s "$LD/lista" ] || exit 1; chmod -R a+rX "$LD"
um() { IFS='|' read -r i n t <<< "$1"; LAB_V2="$LD/m$i/v2" LAB_YML="$LD/m$i/yml" LAB_SQL="$LD/m$i/sql" node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$t" "$LQ/integracao.test.mjs" > "$LD/m$i.out" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ ${t#^}" "$LD/m$i.out" && echo "✔ $n: pego por ${t#^}" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {} < <(grep -E "${SO:-.}" "$LD/lista") | sort -k2 | tee "$LD/r"; echo "defeitos: $(grep -c '^✔' "$LD/r") pegos, $(grep -cE '^(✖|[?])' "$LD/r") não pegos"; ! grep -qE '^(✖|[?])' "$LD/r"
