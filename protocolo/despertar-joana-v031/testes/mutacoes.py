# Gera uma cópia do delta por defeito plantado. Uso: mutacoes.py <delta.sql> <pasta>
import sys
s, pasta = open(sys.argv[1]).read(), sys.argv[2]
M = [
 ("sem herança para o endereço novo", "or prova_eventos._dev_herda(a.id, q.atividade)", ""),
 ("herda sem ter assinatura anterior", "and exists (select 1 from prova_eventos.assinaturas s where s.user_id = a.user_id and s.nome = a.nome and s.id <> a.id and s.verificada_em is not null and s.criada_em <= q.em)", ""),
 ("herda de outra pessoa", "s where s.user_id = a.user_id and s.nome = a.nome and s.id <> a.id and s.verificada_em", "s where s.nome = a.nome and s.id <> a.id and s.verificada_em"),
 ("herda sem limite de 48 h", "and q.em > now() - interval '48 hours'\n       and exists", "and exists"),
 ("herda mesmo com outra assinatura respondendo", "and (b.criada_em <= q.em or exists", "and false and (b.criada_em <= q.em or exists"),
 ("dois endereços novos herdam o mesmo fato", " or exists (select 1 from prova_eventos.dev_envios d where d.assinatura = b.id and d.atividade = q.atividade))", ")"),
 ("endereço antigo esgotado segura o fato", "(v.tentativas >= 5 or v.status_http = 413)", "false"),
 ("contagem dos lembretes recomeça no endereço novo", "select least(count(*), 2)::int", "select least(count(*), 0)::int"),
 ("reenvio desligado no ciclo", "(public.prova_eventos_dev(''reenviar'', ''{}''::jsonb)->''envios'') || (public", "(public"),
 ("reenvio sem espera crescente", "least(power(2, least(d.pedidos, 6)), 60)::int", "0"),
 ("reenvio não troca o token", "update prova_eventos.envios set token_sha = encode(sha256(convert_to(tok, 'utf8')), 'hex') where id = x.id;", ""),
 ("lembrete colado no aviso atrasado", "case when max(d.pedidos) > 1 then min(v.entregue_em) else min(v.criado_em) end primeiro'],", "min(v.criado_em) primeiro '],"),
 ("410 não volta depois da nova verificação", "v.status_http = 410 or v.tentativas >= 5", "v.tentativas >= 5"),
 ("esgotado tenta para sempre", "and s.verificada_em > d.pedido_em", ""),
]
for i, (nome, de, para) in enumerate(M, 1):
    assert s.count(de) == 1, f"trecho da mutação '{nome}' aparece {s.count(de)} vezes"
    open(f"{pasta}/m{i:02d}.sql", "w").write(s.replace(de, para)); open(f"{pasta}/m{i:02d}.nome", "w").write(f"M{i:02d} {nome}")
