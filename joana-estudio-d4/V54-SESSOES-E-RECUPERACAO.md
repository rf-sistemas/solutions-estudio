# v5.4 · Sessões manuais, comunicação com o D1, tela e recuperação — D4 · Demanda nº 20

Continuação da v5.3 (`bf346e6`). Conferido contra as versões mais recentes do D1 (`040253f`, ramo `claude/d1-maestro-piloto`) e do D6
(`6dff85a`, ramo `claude/d6-resumo-automatico`). Proposta **não aplicada**: só laboratório (Postgres 16 descartável, dados fictícios, sem
rede). Nenhum arquivo do D1, D6, D7 ou D8 foi alterado; o contrato `estudio_joana/4` e a guarda do Motor seguem intocados.

Dois ramos, para não misturar código:

| Ramo | Base | O quê |
|---|---|---|
| `claude/d4-v1b-fs6` | v16 `1e0fdff` (que segue intocada) | item 1: proposta V-1b do D1 aplicada literal no `autonomia-d4/` e FS-6 fechado. Ver `autonomia-d4/V1B-FS6.md` naquele ramo. |
| `claude/d4-v54-sessoes-recuperacao` | v5.3 `bf346e6` | itens 2 a 5 (este documento) e a revalidação da trava do D1 `040253f`. |

## 1. V-1b e FS-6 (ramo `claude/d4-v1b-fs6`)

- O diff `protocolo/maestro/ciclo/PROPOSTA-D4-V1b.diff` do D1 `040253f` foi aplicado com `git apply`, sem mudar uma linha.
- O D4 não copia o código do D1: `conferirConclusao` é **injetado** (o laço e o MCP da fila só repassam `conferirConclusao`, `escopo` e `pontas`).
- FS-6 (parecer D3 `4dc818d`): no gerador do D3 (semente 20261221, 400 casos), 58 conclusões fora do padrão avançavam sem a V-1b; com ela, 0.
- Bateria do `autonomia-d4`: 104 testes sem falha; mutações 33/33 mortas, controle vivo.

## 2. Contrato SESSAO-MANUAL/1 reconhecido no canal

- O leitor é o do D6, **cópia literal**: `sessoes/sessoes-manuais.js` (o teste S01 confere o SHA-256 contra `6dff85a`). Nenhuma regra própria.
- Só a linha que **começa** com `SESSÃO:` ou `SESSAO:` é sessão. Mensagem comum que fala de sessão continua mensagem (nada é deduzido).
- Na conversa (`POST /estudio/v1/pedidos/<protocolo>/mensagens`): só quem lê o pedido. A linha de sessão **não** vira fala para a Joana.
  - Válida: 202 e vai ao D1.
  - Inválida: 422 com os erros do leitor do D6 (ex.: "impedimento exige o motivo em texto").
- Rota própria `POST /estudio/v1/sessoes` com `{linha}` ou `{evento}` (botão "Sessão manual" da tela). Sem o módulo instalado: 503, e a
  conversa funciona como antes.
- `por` = `canal-d4:<pessoa>`, como pede o contrato ("identificação do canal + pessoa").

## 3. Comunicação das sessões com o D1 (sem duplicar o D1)

- O D1 é o dono da gravação (`pts_hml.sessoes_manuais`, `POST /pts/v1/sessoes`). Em 21/12 **nenhum ramo do D1 tem a parte de sessões**.
  O D4 não a escreve: no laboratório o lado do D1 é **imitado** com a proposta SQL do próprio D6 (`sessoes/sql/sessoes-manuais.sql`, lida
  por `git show`, sem mudança) atrás de um `fetch` falso com as duas rotas do contrato.
- `sessoes/sessoes-canal.mjs`:
  - `criarClienteSessoesD1`: `POST /pts/v1/sessoes` e `GET /pts/v1/painel/sessoes?horas=N`; exige https e a credencial do canal (segredo da
    função, nunca no navegador); manda `Bearer`; na leitura só aceita o formato `SESSAO-MANUAL/1`.
  - `criarSessoesCanal`: valida pelo leitor do D6, guarda na **caixa de saída** e tenta entregar já; `despachar()` reenvia o que ficou.
- Caixa de saída `estudio_joana.sessoes_saida` (não é registro de sessão; é só a fila até o D1 confirmar):
  - chave do contrato `sessao_id|tipo|em|dev`: reenvio idêntico não duplica;
  - 2xx com `ok` = enviada; 400/409/422 ou `ok:false` = recusada com o motivo, sem nova tentativa;
  - rede, 404 (rota ainda não publicada), 408, 429, 5xx = fica na fila, nova tentativa com espera 2^n min (até 60): **nada se perde**;
  - dois despachantes não pegam a mesma (reserva de 2 min);
  - não se apaga; o evento guardado não muda; resultado final não muda (gatilho).
- Monitor do D5 (`public.estudio_joana_monitor`): bloco `sessoes` (na fila, enviadas, recusadas, na fila há mais de 30 min, última enviada) e
  o motivo "sessões manuais na fila do canal há mais de 30 min sem chegar ao D1".
- **Para o D1 ligar:** publicar `POST /pts/v1/sessoes` e `GET /pts/v1/painel/sessoes` conforme o contrato do D6 e dar ao canal uma
  credencial própria. Até lá o canal só acumula na fila.

## 4. Tela: recebimento técnico × resposta definitiva

> **v5.5 (ajuste da Joana):** o recebimento técnico deixou de ser mensagem na conversa e no adaptador; fica só no registro interno e
> como estado da mensagem. Ver `V55-AJUSTE-JOANA.md`.

- Cada evento da conversa traz `natureza` e `definitiva`:
  - `recebimento_confirmado` → `recebimento_tecnico`, `definitiva: false`, autor `sistema`;
  - `resposta_joana` → `resposta_definitiva`, `definitiva: true`.
- Cada mensagem do solicitante traz `acompanhamento.estado`: `enviada` → `recebida_tecnicamente` → `respondida` (ou `tratada`), com as horas.
- Texto novo da confirmação: "Confirmação automática: sua mensagem chegou ao canal da Joana. Ainda não é a resposta dela; a resposta
  definitiva vem aqui, em seguida." (antes: "Recebemos sua mensagem. A Joana vai responder em seguida.").
- Adaptador `sol.canal-joana/1`: o recebimento técnico agora **aparece** (antes era pulado), sempre como `de: "sistema"`, nunca como fala
  da Joana, com texto que diz que ainda não é a resposta. Vale mesmo numa tela que ignore os campos novos.
- **Nota ao D8 (sugestão, não alterado):** `estudio-integrado/canal-d4/tela-canal.js` (`77a13ec`) mostra o evento por `TIPO[e.tipo]`. Sem
  uma entrada `recebimento_confirmado` (ex.: "RECEBIDO · confirmação automática"), a tela mostra `RECEBIMENTO_CONFIRMADO`. Sugere-se usar
  `definitiva` para o destaque visual da resposta da Joana.

## 5. Recuperação das mensagens entregues sem tratamento

- Op `recebimento_recuperar` (só login MCP de papel `joana`, como as demais do recebimento/1). Parâmetros: `limite_min` (padrão 30, 5 a
  1440), `max_recuperacoes` (padrão 3), `limite`.
- Recupera a mensagem **pendente** que foi **entregue** (à Joana pelo v0.2 = confirmação técnica, ou a um recebedor pela caixa) e está sem
  resposta e sem tratamento há mais de `limite_min`:
  - a reserva vencida é solta e a mensagem volta à frente da caixa, como reentrega, **com o mesmo idem de resposta** (não duplica resposta);
  - uma vez por janela; reserva ainda válida não é tocada; nunca entregue e já respondida não entram;
  - o contador `recuperacoes` só sobe; passou de `max_recuperacoes` = `escalar` com o motivo "levar à Joana/Renato".
- Recebedor (`recebimento/recebedor-joana.mjs`): opção `recuperar` (desligada por padrão). Ligada, recupera antes de pegar a caixa e
  devolve `resumo.recuperadas` e `resumo.escalar`.
- Monitor: `caixa.entregues_sem_tratamento_ha_mais_de_30_min`, `caixa.para_escalar` e os motivos correspondentes.

## Trava ENTREGA do D1 revalidada em `040253f`

- `testes/trava-entrega.test.mjs` agora usa a trava de `040253f`: `d1_entrega_motivo(detalhe, escopo, ordem)`; E-4 exige repositório de
  classe `execucao`; E-6 exige ramo `entrega/<ordem em minúsculas>`. Casos novos: ramo de outra ordem (E-6), `solutions-tests` (classe
  auditoria) e `maestro-canal` (classe canal) recusados (E-4).
- Os achados da v5.3 **continuam valendo** em `040253f`: F-1 (confere o detalhe inteiro, grava `left(2000)`), F-2 (sem
  `registro_escopo` tudo é recusado) e F-4 (`credencial_registrar` conclui sem ENTREGA). 8/8 testes.

## Evolução e volta

- Só colunas e tabela novas, vazias: `recebimento.recuperacoes`/`recuperado_em` e `sessoes_saida`. Nenhuma linha da v4 muda.
- A volta v5→v4 (`sql/d4_joana_estudio_volta_v5_para_v4.sql`, v4 byte a byte, sha256 `604090d1…`) agora também tira o gatilho e a função
  `_sessao_protegida`; tabelas e colunas ficam. A volta completa (`d4_joana_estudio_volta.sql`) já apaga o esquema inteiro.

## Testes

- `testes/v54.test.mjs`: S01–S07 (sessões), T01–T02 (tela), U01–U03 (recuperação).
- Bateria completa: 162 (d4) + 86 (d4v16) + 86 (d4v16sem), nenhuma falha (`evidencias/saida-testes-v54.txt`). tsc estrito sem erro
  (`evidencias/saida-tsc-v54.txt`).
- Mutações: 247/247 mortas (40 novas da v5.4: S145–S170, J67–J82), controles C00–C06 vivos. Equivalentes documentados: S148 e J79
  (`evidencias/saida-mutacoes-v54.txt`).
