# D6 · resumo dos dias simulados. Uso: python3 agrega.py <pasta de saída>
import json,glob,re,collections,sys,os
D=sys.argv[1]
g=collections.defaultdict(list)
for f in sorted(glob.glob(D+'/*.json')): g[re.sub(r'-s\d+\.json$','',os.path.basename(f))].append(json.load(open(f)))
v=0;tot=0
for k,R in g.items():
  o=[]
  for d in ('D1','D2'):
    x=[r['porDev'][d] for r in R]; rg=lambda q:(lambda a:f"{min(a)}-{max(a)}" if min(a)!=max(a) else str(a[0]))([q(i) for i in x])
    o.append(f"{d} ac {rg(lambda i:i['acionamentos'])} ok {rg(lambda i:i['concluidas'])} med {rg(lambda i:i['espera_min']['mediana'])} p95 {rg(lambda i:i['espera_min']['p95'])} ocup {rg(lambda i:round(100*i['ocupacao']))} presas {[len(i['presas']) for i in x]} quedas {[i['quedas'] for i in x]}")
  v+=sum(sum(r['invariantes'].values()) for r in R); tot+=len(R)
  print(k,'|',' | '.join(o),'| pico/h',max(r['pico_fogos_hora'] for r in R),'| painel',[(r['painel']['ordens_no_banco'],r['painel']['ordens_mostradas']) for r in R][:1],'| tarefa',[tuple(r['mesma_tarefa_ao_mesmo_tempo'].values()) for r in R],'inv',sum(r['invasoes']['tentadas'] for r in R),'imp',[r['impedidas'] for r in R],'erros',sum(len(r['erros']) for r in R), {a:b for a,b in list(R[0]['recusas'].items())[:4]})
print('dias',tot,'violações',v, 'acionamentos', sum(sum(p['acionamentos'] for p in r['porDev'].values()) for R in g.values() for r in R), 'invasoes', sum(r['invasoes']['tentadas'] for R in g.values() for r in R))
for n in ('I-oito-devs-s1','I-oito-devs-expediente-s1'):
  if not os.path.exists(f'{D}/{n}.json'): continue
  r=json.load(open(f'{D}/{n}.json')); print(n,[(d,p['acionamentos'],p['concluidas'],p['espera_min']) for d,p in r['porDev'].items()], r['lat']['pts_central_d4.emitir_unico'])
