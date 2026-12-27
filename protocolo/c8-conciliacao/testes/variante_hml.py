#!/usr/bin/env python3
"""Reconstrói, a partir do contrato 0011b75, os dois corpos que o HML tem hoje sem os comentários (ORD-20261224-AQTCYZ6M).
SÓ LABORATÓRIO: a saída é SQL para o Postgres descartável de rodar.sh. Nada daqui vai para a instalação, que só compara md5.

Regra única, linha a linha, e nada além dela: sai a linha cujo começo (sem os espaços) é "--"; das outras sai o sufixo /\\s+--.*$/.
Os demais bytes, os LF e os espaços finais ficam. Uso: variante_hml.py <pasta supabase do contrato> [sql|tabela|<nome de uma função>]"""
import hashlib, re, sys

ALVOS = [  # função, arquivo do contrato, (md5, tamanho) da fonte, (md5, tamanho) lidos no HML em 24/12 e escritos na ordem
    ("motor_ciclo", "pts_hml.motor_ciclo()", "pts_hml_v2_motor.sql", ("3a960ad7eb472a352aa37f1c018f349a", 5190), ("2178306662b498e8b29cf3cd003dbb7a", 4947)),
    ("transicao_ok", "pts_hml.transicao_ok(text,text)", "pts_hml_v2_seguranca.sql", ("09d7ff67130723323118d91bbfc06519", 751), ("06e4401a10b87fb078254624f3253e04", 638)),
]
def sem_comentarios(corpo):
    return "\n".join(re.sub(r"\s+--.*$", "", l) for l in corpo.split("\n") if not l.lstrip().startswith("--"))
def medida(s):
    return hashlib.md5(s.encode()).hexdigest(), len(s)

pasta, modo = sys.argv[1], (sys.argv[2:] or ["sql"])[0]
for nome, assinatura, arquivo, fonte, hml in ALVOS:
    texto = open(f"{pasta}/{arquivo}", encoding="utf-8", newline="").read()
    corpos = re.findall(r"^create or replace function pts_hml\." + nome + r"\([^\n]* as \$\$(.*?)\$\$", texto, re.S | re.M)
    if len(corpos) != 1: sys.exit(f"{nome}: esperava uma definição em {arquivo}, achei {len(corpos)}")
    corpo = corpos[0]; novo = sem_comentarios(corpo)
    # o impedimento da ordem: se a reconstrução não for exata, para aqui
    if medida(corpo) != fonte: sys.exit(f"{nome}: a fonte não é a esperada: {medida(corpo)}")
    if medida(novo) != hml: sys.exit(f"{nome}: a reconstrução não bate com o HML: {medida(novo)}")
    if modo == "tabela":
        print(f"{assinatura}|{hml[0]}|{hml[1]}"); continue
    if modo not in ("sql", nome): continue
    # troca só o corpo, por cima da definição que o banco tem: atributos, dono e permissões ficam
    print(f"""do $c8troca$ declare d text; velho text; begin
  select pg_get_functiondef(oid), prosrc into d, velho from pg_proc where oid = '{assinatura}'::regprocedure;
  if md5(velho) <> '{fonte[0]}' or (length(d) - length(replace(d, velho, ''))) <> length(velho) then raise exception '{nome}: corpo de partida inesperado'; end if;
  execute replace(d, velho, $c8corpo${novo}$c8corpo$);
end $c8troca$;""")
