# CN-2 · Lembrete da mensagem confirmada e não respondida (D4, 25/12/2026)

**Situação: laboratório.** Nada foi aplicado, ligado, publicado ou mesclado, e nada gerou despesa.

Ramo independente, criado a partir da `8712f73`. Nenhum arquivo daquele pacote mudou (R-01): **a homologação dele segue sem esperar por este**.

## O defeito

Achado do D3 (`solutions-tests@ac537f9`). Se a Joana confirmava o aviso e não respondia, a mensagem deixava de ser lembrada. Os avisos da coordenação daquela conversa também ficavam presos.

## A regra agora

- Mensagem confirmada e sem resposta é lembrada na mesma régua das outras: **10 min, 30 min, 4 h e 24 h**, no máximo 4 lembretes. A espera conta da confirmação.
- Para assim que a mensagem é respondida, ou tratada sem resposta (`estudio_tratar`).
- Enquanto a Joana está com a mensagem reservada pela caixa, não há lembrete.
- **Sem duplicidade:** cada lembrete tem um identificador próprio e sai uma vez. Um aviso já confirmado cujo registro de entrega se perdeu não é entregue de novo.
- Acabados os lembretes, `prova_eventos_canal('situacao')` mostra `lembretes_esgotados`, e não mais `confirmada_sem_resposta`.

Só muda a função `public.prova_eventos_canal`, do D4. Não há tabela, agenda nem envio novo.

## Instalar e voltar (só com auditoria do D3 e autorização do Renato)

| | Arquivo |
|---|---|
| Passo 20, depois dos 19 do pacote | `sql/lembrete_confirmada.sql` |
| Conferir (`t`) | `sql/conferir.sql` |
| Volta, antes das voltas do pacote | `sql/lembrete_confirmada_volta.sql` |

- Não liga nada. Com a comunicação contínua desligada, não tem efeito.
- Com o passo 20 instalado, a linha `prova_eventos_canal` de `conferir_conjunto.sql` do pacote dá `f`. É a única que pode; para ela vale `sql/conferir.sql` (R-08).
- Mensagem que já estava confirmada e parada, dentro do prazo de 7 dias, recebe um lembrete logo depois da instalação, e não uma rajada (LC-12).

## Provas

`DENO=caminho bash lembrete-confirmada-d4/testes/rodar.sh` (cerca de 2 min). Saída em `evidencias/saida-testes.txt`.

| O quê | Resultado |
|---|---|
| Instalação, volta e conferência (R-01 a R-08) | 8/8 |
| Casos do CN-2 (LC-01 a LC-12) | 12/12 |
| Os 22 casos de `integracao.test.mjs` do pacote, com o CN-2 | 22/22 |
| Sem o CN-2 | falham 10 dos 11 casos aplicáveis; o LC-05, caminho normal, passa |
| Defeitos plantados | 6/6 pegos |

## Limites

- Se nenhuma resposta vier depois do 4º lembrete, os avisos da coordenação daquela conversa continuam esperando. A situação acusa, mas ninguém é avisado ativamente.
- Quando a mensagem não pede resposta, a Joana deve usar `estudio_tratar`. Só confirmar gera lembrete.
- Para repetir a sonda CV-04 do D3: o relógio de `lab.mjs` do pacote não move `envios.confirmado_em`, e sem isso o lembrete parece não sair. `testes/lembrete.test.mjs` corrige o relógio.
- O caso CC-24 de `comunicacao-continua-d4` registrava o comportamento antigo ("não há lembrete"); deixa de valer com o passo 20.
- Testado em PostgreSQL 16; ChatGPT, rede e passagem do tempo são simulados.
