# CD-A · versões incompatíveis da coordenação e do acionamento

**Laboratório, 25/12/2026. Nada aplicado, ligado ou publicado.** Achado: parecer D3 `solutions-tests@778992e`. Base: `71467be`.

| Tentativa | Resposta |
|---|---|
| `d4_coordenacao.sql` sem acionamento, ou sobre um acionamento anterior ao R1-A | recusa com "INCOMPATÍVEL", diz o que aplicar antes, e nada é gravado |
| `d4_acionamento.sql` sobre uma coordenação anterior ao R1-A | recusa. Sem isso, D1 a D3 ficariam sem a conferência da credencial, sem aviso |
| Arquivo **antigo** rodado à mão sobre o par certo | o arquivo antigo não sabe recusar. A linha 13 de `sql/conferir-antes.sql` acusa, e o par novo não reaplica por cima |

A trava olha se a regra da credencial está ligada às funções, não um número de versão. Por isso continuam aceitos: reaplicar em qualquer ordem, o acionamento da `3e2fb8c` e o banco com o R1-A ou o dia inteiro desfeitos pela volta própria.

**Atualizar uma coordenação antiga:** `d4_coordenacao_volta.sql` (guarda as assinaturas e exige suspender proposta em vigor), `d4_acionamento.sql`, `d4_coordenacao.sql`. Reaplicar por cima, que antes era aceito, agora é recusado. Pelos relatos, não há coordenação instalada no HML.

**Instalar e voltar:** a ordem de `ORDEM-HML.txt` não muda. Rodar `conferir-antes.sql` também **depois** de instalar: a linha 13 tem de vir `true`; as linhas 10 e 12 virão `false`, porque já estará instalado.

Testes: `bash coordenacao-d4/testes/versoes/rodar.sh`. Saída em `evidencias/versoes.txt`.
