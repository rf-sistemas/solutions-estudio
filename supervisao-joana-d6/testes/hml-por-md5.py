# Remonta, SÓ para o laboratório, as funções da Central como estão no HML: procura cada uma no histórico dos dois repositórios e só aceita a que dá o MESMO md5 lido do HML (só leitura, 27/12/2026 ~14:15 Bahia).
# python3 -I hml-por-md5.py <solutions-tests> <solutions-estudio> <banco com a bancada> <saida.sql>   com PSQL no ambiente. A saída tem fonte privada: nunca gravar neste repositório.
import subprocess,re,json,hashlib,os,sys
TESTS,EST,DB,SAIDA=sys.argv[1:5]
want={"central_ciclo":"4f4687780f621e4846864311cb3bc87b","d3_parada_ciclo":"604689a3cd5caba33cd8af4596289f64","d1_conclusao_guarda":"27b7b06fd0f90ce3e64b666de8570fbb","d1_fase_na_validade":"fdbbb78b59a63ce7d117a46948b3af4c","pts_central":"187f5d49bb034311f3ed49d8099c9da4","d1_recebimento_guarda":"0c7d71dd29ddf0dd08a612aa849bcaa4","d1_sessao_encerrada":"23e1cadd54c4cd7ad44c7fa74c6e9473","pts_central_d4":"b2c2200b09e82f4929d2c69f4f8eb847","_prazo_agente":"ea691520b8afd3056787a0e3ee896676","d4_fila_classificada":"dc5d2976fa48bae6b712139f020d0da0","_ret_avaliar":"f887b1664ab78e96696e990010473fb0","_missao_etapa":"60e53d2cda1a672beac8c07b95c4dcd0","d1_no_intervalo":"4793dd78a00ea07fa61448f3106cd7af"}
sch={"pts_central":"public","pts_central_d4":"public","_ret_avaliar":"joana_memoria","_missao_etapa":"joana_memoria"}
seen={}; blobs=set()
for repo in (TESTS,EST):
    out=subprocess.run(["git","-C",repo,"rev-list","--all","--objects"],capture_output=True,text=True).stdout
    for l in out.splitlines():
        p=l.split(" ",1)
        if len(p)==2 and p[1].endswith((".sql",".json",".txt")): blobs.add((repo,p[0],p[1]))
print(len(blobs))
cands={k:{} for k in want}
for repo in {b[0] for b in blobs}:
    ids=[b for b in blobs if b[0]==repo]
    p=subprocess.Popen(["git","-C",repo,"cat-file","--batch"],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    for _,h,path in ids:
        p.stdin.write((h+"\n").encode()); p.stdin.flush(); head=p.stdout.readline().split(); t=p.stdout.read(int(head[2])).decode("utf8","replace"); p.stdout.read(1)
        if len(t)>3_000_000: continue
        texts=[t]
        if path.endswith(".json"):
            try:
                j=json.loads(t)
                def w(o):
                    if isinstance(o,str) and 'FUNCTION' in o: texts.append(o)
                    elif isinstance(o,dict): [w(x) for x in o.values()]
                    elif isinstance(o,list): [w(x) for x in o]
                w(j)
            except Exception: pass
        for tx in texts:
            for k in want:
                for m in re.finditer(r'(?is)create (?:or replace )?function (?:"?\w+"?\.)?"?'+re.escape(k)+r'"?\s*\(.*?\bas\s+(\$\w*\$).*?\1[^;]*',tx):
                    s=m[0]; 
                    if len(s)<60000: cands[k].setdefault(hashlib.md5(s.encode()).hexdigest(),(s,path))
P2=os.environ["PSQL"].split()
subprocess.run(P2+["-q","-c","drop database if exists hx","-c","create database hx template "+DB+""])
ok=[]
for k,c in cands.items():
    f=None
    for s,path in c.values():
        s2=re.sub(r'(?i)^create (?:or replace )?function','CREATE OR REPLACE FUNCTION',s,count=1)
        sc=sch.get(k,"pts_hml")
        q=f"begin;set check_function_bodies=off; do $z$ declare f regprocedure; begin for f in select p.oid::regprocedure from pg_proc p where proname='{k}' and pronamespace='{sc}'::regnamespace loop null; end loop; end $z$;\n{s2};\nselect 'M'||md5(pg_get_functiondef(p.oid)) from pg_proc p where proname='{k}' and pronamespace='{sc}'::regnamespace;rollback;"
        r=subprocess.run(P2+["-d","hx","-qtA"],input=q,capture_output=True,text=True)
        if 'M'+want[k] in r.stdout: f=(s2,path); break
    print(k,len(c),"OK "+f[1] if f else "FALTA")
    if f: ok.append(f[0]+";")
open(SAIDA,"w").write("set check_function_bodies=off;\n"+"\n".join(ok))
open(SAIDA,"a").write("""
create trigger d1_fase_na_validade before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d1_fase_na_validade();
create trigger guarda_conclusao_p1 before insert on pts_hml.ordem_atividade for each row when (new.fase = 'conclusao') execute function pts_hml.d1_conclusao_guarda();
create trigger guarda_recebimento_a3 before insert on pts_hml.ordem_atividade for each row when (new.agente = 'dev1-claude' and new.fase = any (array['recebida','sessao_iniciada','execucao'])) execute function pts_hml.d1_recebimento_guarda();
insert into pts_hml.config (chave, valor) values ('d1_intervalo_por_conclusao','true'),('d1_impedida_exige_reabertura','false'),('central_prazo_agente','{"desenvolvedor-3":{"prazo_sessao_min":45,"sem_recebida_min":25}}') on conflict (chave) do update set valor = excluded.valor;
""")
subprocess.run(P2+["-q","-c","drop database if exists hx"])
