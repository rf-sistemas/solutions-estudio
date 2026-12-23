#!/bin/bash
# PG16 local: v1 (5b5eea1) + o que a Joana mudou na implantação (funções conferidas no banco, só leitura) + apoio → "estado implantado".
# Depois disso, os testes aplicam a v1.1 (joana_integral_v1_1_tst.sql) por cima, como seria no solutions-estudio.
set -e; cd "$(dirname "$0")/.."; ./carregar.sh >/dev/null
./pg.sh psql -q -f v11/apoio-implantado.sql
python3 -c "
import sys
for f in ['v11/implantado-funcoes.sql','v11/implantado-prova_eventos.sql']:
    t=open(f).read(); parts=[x.strip() for x in t.split('-- ====') if x.strip()]
    sys.stdout.write(';\n'.join(parts)+';\n')" | ./pg.sh psql -q -f -
./pg.sh psql -q -c "drop trigger if exists teste_ji on joana_memoria.ensaio_api; create trigger teste_ji after insert on joana_memoria.ensaio_api for each row execute function joana_memoria._ao_mensagem(); alter table joana_memoria.ensaio_api disable trigger teste_ji; alter table estudio_joana.eventos disable trigger joana_integral_imediato;
  update joana_memoria.config set valor = to_jsonb('a8900fbb-9838-45cd-9c27-897ccb7837fb'::text) where chave = 'renato_uid';
  update joana_memoria.config set valor = '\"http://local/functions/v1/joana-integral\"' where chave = 'url_funcao';
  update joana_memoria.config set valor = '0.1' where chave = 'teto_dia_usd';"
echo "estado implantado carregado"
