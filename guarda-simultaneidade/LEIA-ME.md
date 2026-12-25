# Guarda de simultaneidade da Central — D1 (parecer D5, nota 66: P-1 / F-1, PN-05 e PN-10)

LABORATÓRIO. Nada aplicado no HML. Sem despesas. Não toca D6, D7, D8, v29, S20, C-8, ritmo nem as guardas existentes.

## O que muda (aditivo: 2 funções + 2 gatilhos) — `sql/guarda.sql`
- **G-1 (PN-05) um acionamento por desenvolvedor** — gatilho `d1_acionamento_exclusivo` antes de gravar em `acionamentos_central`.
  Recusa acionar uma ordem se outra ordem do mesmo agente está acionada, recebida, em execução **ou pendente à espera da retomada automática** (`reacionar`).
  A causa do P-1: a trava de emissão (`emitir_unico`) olhava só acionada/recebida/em_execucao e deixava passar a 2ª finalidade enquanto a 1ª esperava a retomada.
  A recusa começa com `central: ` → a central.ts responde "não acionado (ocupado)"; a ordem nova fica **pendente, sem impedimento**, e sai pela retomada segura depois.
- **G-2 (PN-10) uma sessão efetiva por ordem** — gatilho `d1_sessao_efetiva` antes de gravar em `ordem_atividade` (só fases de agente).
  Segunda `recebida` de outra sessão: recusada. Segunda `sessao_iniciada` diferente: recusada. Repetir a mesma sessão continua valendo.
  Agente de sessão estável (sessão da recebida = da sessão iniciada): fase de outra sessão recusada, inclusive impedimento.
  Reabertura de ordem impedida (retomada depois de impedimento) começa novo ciclo. A retomada automática NÃO começa novo ciclo.

## Resultado (evidencias/suite.txt)
| Caso | Antes | Depois |
|---|---|---|
| GS-01 PN-05 retomada pendente + 2ª finalidade | 2 ordens acionadas juntas | 2ª fica pendente (ocupado); só a 1ª é reacionada |
| GS-02 depois da conclusão da 1ª | — | 2ª sai pela retomada segura |
| GS-03 F-1 duas retomadas simultâneas | 1 | 1 (trava atual preservada) |
| GS-04 PN-10 D1 duas sessões na mesma ordem | 2 recebidas, 3 sessões | 1 recebida; 2ª recusada; D1 segue trocando o run |
| GS-05 D3 canal direto | já recusava | igual (preservado); sessão estável fora do canal: intruso recusado |
| GS-06 reabertura de ordem impedida | — | nova sessão recebe (201) |
| GS-07 retomada automática (reaciona 1×, depois impedimento + decisão) | igual | igual |
| GS-08 volta | — | banco idêntico ao de antes |

Regressão: suíte do ritmo (RC-01..22) com a guarda instalada: **22/22**. Guarda: **8/8**.
Mutações (evidencias/mutacoes-8.txt): 6 de 6 relevantes pegas. Duas são equivalentes hoje e ficaram fora da contagem:
a trava consultiva (a trava atual por agente já serializa — GS-03 "antes" = 1) e `o.id <> new.ordem` (a própria ordem chega à retomada com `reacionar` já desligado). Ficam como defesa.

## Limite conhecido
O D1 grava cada fase com um run diferente do GitHub: para ele a guarda garante recebida e sessão iniciada únicas, mas não distingue um impedimento vindo de uma sessão perdedora. No D3 o canal direto já amarra a sessão.

## Roteiro de reversão
`psql -f sql/guarda_volta.sql` — tira os 2 gatilhos e as 2 funções; nada mais foi criado. Pode rodar com janela aberta. GS-08 prova que o banco volta idêntico.
Instalação (quando autorizada): `psql -f sql/guarda.sql` (para se já instalada ou se a Central faltar).

## Como reproduzir
`bash testes/rodar.sh` (PG16 + Node 22; bancada do ritmo em ad4908c) · `bash testes/mutacoes.sh`
