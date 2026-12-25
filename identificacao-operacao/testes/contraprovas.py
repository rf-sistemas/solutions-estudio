# tira uma regra por vez e exige que o teste dela falhe; cada variante num banco próprio do mesmo servidor descartável
import os,re,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
S=open('../sql/operacao.sql').read(); P=os.environ['PSQL'].split(); mal=0
M=[("não vista só vale por 15 minutos, como na v2","ID-01","and id is distinct from r.id\n    and exists","and id is distinct from r.id and iniciada_em > t - interval '15 minutes'\n    and exists"),
("não vista só segura se o texto for parecido","ID-01","and id is distinct from r.id\n    and exists","and id is distinct from r.id and joana_op.semelhanca(sinais, p_sinais) >= c.parecida\n    and exists"),
("quem não manda código passa direto","ID-02","if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'","if p_apos = '{}' then o := null; end if; if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'"),
("fila separada por ferramenta","ID-03","where usuario = u and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id\n","where usuario = u and ferramenta = p_ferramenta and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id\n"),
("ordem anterior não precisa ser citada","ID-05","or (ferramenta = 'ordem_emitir' and","or (false and"),
("parecida já vista passa sem citar","ID-05","sinais && p_sinais and joana_op.semelhanca(sinais, p_sinais) >= c.parecida)","false)"),
("citar a parecida não adianta","ID-06","and not codigo = any(p_distinta_de)\n","\n"),
("execução interrompida ainda grava","ID-07","r.id is null or r.estado <> 'executando'","r.id is null"),
("retomar não confere a fila","ID-08","if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'","if p_retomar is not null then o := null; end if; if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'"),
("retomada perde o número reservado","ID-09","coalesce(r.reserva, p_reserva,","coalesce(p_reserva,"),
("sem trava por login","ID-10","  perform pg_advisory_xact_lock(hashtextextended('joana_op:' || u::text, 0)); t := coalesce(p_agora, clock_timestamp());","  t := coalesce(p_agora, clock_timestamp());"),
("código de qualquer alvo vale","ID-12","codigo = any(p_apos) and a = any(alvos)), 0)","codigo = any(p_apos)), 0)"),
("lista não diz o que ficou de fora","ID-13","count(*) filter (where n > 50)) from f","0) from f")]
def uma(x):
    i,(n,t,a,b)=x; assert S.count(a)==1,(n,S.count(a)); db=f"m{i}"
    subprocess.run(P+["-d",db,"-q","-v","ON_ERROR_STOP=1"],input=S.replace(a,b)+open('laboratorio.sql').read(),text=True,check=True)
    r=subprocess.run(["node","--test","--test-reporter=tap","--test-name-pattern",t,"operacao.test.mjs"],env={**os.environ,"PSQL":os.environ["PSQL"]+" -d "+db},capture_output=True,text=True)
    m=re.search(r"^not ok \d+ - "+t,r.stdout,re.M); return bool(m), "DETECTADA" if m else "ESCAPOU  ",t,"·",n
Q=[int(x) for x in os.environ.get('SO','').split(',') if x] or range(len(M))
for i in Q: subprocess.run(P+["-q","-c",f"create database m{i} template template0"],check=True)
with ThreadPoolExecutor(4) as E:
    for ok,*l in E.map(uma,[x for x in enumerate(M) if x[0] in Q]): mal+=not ok; print(*l)
print(f"{len(Q)-mal}/{len(Q)} detectadas"); sys.exit(bool(mal))
