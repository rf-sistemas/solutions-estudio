# SOL20-BOTAO-01 — 1º teste completo de desenvolvimento autônomo pelo Solutions (D8, 22/12/2026)

Ordem da Joana: Demanda 20, SOL20-BOTAO-01. Piloto oficial (22/12): o botão **Consultar** passa de **#6B7280** para **#1D4ED8**, e a altura vai de **40 para 48 px**. O campo ao lado continua com 40 px; o texto e os demais elementos são preservados.
O adaptador de leitura da prévia para a tela do D7 está na seção [Adaptador da prévia do Maestro](#adaptador-da-prévia-do-maestro-alteracao-maestro1).
A decisão pelo contrato do D4 (DECISAO-MAESTRO/1 @825bd24) e as correções CA estão na seção [Decisão segura](#decisão-segura-decisao-maestro1-do-d4).
A tela de assinatura do D7 (@f1644d3) ligada ao servidor do D4 (@f977c0e) está na seção [Assinatura do Maestro](#assinatura-do-maestro-d7-f1644d3--d4-f977c0e).
Este trabalho é um **teste executável** e uma **demonstração** do fluxo inteiro. Ele usa simuladores locais substituíveis no lugar dos componentes que ainda estão em desenvolvimento.

O que **não** foi feito:
- Nenhum arquivo do D1 (nem de outro dev) foi alterado.
- Nenhum banco compartilhado foi usado.
- Sem merge, implantação ou despesa.
- A validação do D2, que foi abortada, não foi retomada.

## Como rodar

| Comando (na raiz do repositório) | O que faz |
|---|---|
| `bash estudio-integrado/sol20-botao-01/bin/rodar.sh` | Teste completo: 26 cenários, cerca de 90 s |
| `… rodar.sh --saida <pasta>` | O mesmo, gravando `testes.txt` e `evidencias.json` |
| `… rodar.sh --demo <pasta>` | Demonstração: `demonstracao.html` (página única, com imagens), `.md`, `.json` e a prévia |
| `… rodar.sh --contraprova` | Desliga uma regra por vez e confere que o teste dela falha (14 regras, inclusive as do adaptador) |
| `… rodar.sh --previa [<pasta>]` | Adaptador da prévia do Maestro na tela do D7: 8 cenários (P-01..P-08), cerca de 40 s; com pasta, grava telas e evidências |
| `… rodar.sh --demo-previa <pasta>` | Demonstração do fluxo integrado: `demonstracao-previa.html` (com as telas), `.md`, `.json` |
| `… rodar.sh --decisao [<pasta>]` | Decisão segura com a Central do D4 @825bd24 (Postgres descartável) e a tela do D7: 7 cenários (D-01..D-07), cerca de 70 s |
| `… rodar.sh --contraprova-decisao` | A contraprova com a Central do D4 no ar: as 14 regras e mais 7 da decisão |
| `… rodar.sh --suite-d3 <solutions-tests> [<pasta>]` | Suíte CONTRATO-ALVO/1 do D3 (@9b43b2c, lida do checkout dele) contra o alvo do D8 |
| `… rodar.sh --assinatura [<pasta>]` | Tela de assinatura do D7 @f1644d3 com o servidor do D4 @f977c0e: 9 cenários (S-01..S-08), cerca de 85 s |
| `bin/laboratorio-galaxy.sh` | Laboratório da assinatura numa porta fixa (8080) para abrir no Galaxy Tab S9; ver `assinatura-d7/LABORATORIO-GALAXY.md` |
| `navegador/montar-pagina.mjs <retrato> <saída>` | O mesmo laboratório da assinatura inteiro no navegador (Central do D4 + réplica do banco em JavaScript conferida contra o SQL real, sem servidor nem Codespace); ver `navegador/LABORATORIO-NAVEGADOR.md` |
| `navegador/sombra-banco.mjs <retrato> <endereço> [roteiro]` | Confere a réplica do banco contra o SQL real do D4, chamada por chamada, pela tela de assinatura |
| `… rodar.sh --demo-assinatura <pasta>` | Demonstração para o Galaxy (`demonstracao-assinatura.html`/`.md`) a partir das saídas do `--assinatura` |
| `… rodar.sh --demo-decisao <pasta>` | Demonstração da decisão segura (`demonstracao-decisao.html`/`.md`) a partir das saídas do `--decisao` |

Requisitos:
- Node 20 ou mais novo, `git` e o Chromium do Playwright.
- O Maestro do D1 é lido do commit `040253f` por `canal-d4/integracao-maestro/alheios-maestro.mjs`, conferido pelo blob e sem cópia no git.
- Cada execução cria repositórios git **temporários** (`laboratorio/app-ficticio` e `laboratorio/pareceres`). Nada vai ao GitHub.

## As 7 etapas e quem faz cada uma

| Etapa | Porta (`portas/contrato.mjs`) | Hoje, neste teste | Origem | Componente real que entra no lugar |
|---|---|---|---|---|
| 1. Renato solicita | `fluxo.solicitar()` | Pedido com chave. O mesmo pedido repetido continua sendo um só | orquestrador D8 | Conversa do Estúdio (SOL/D7) e canal do D4 |
| 2. Joana interpreta | `joana.interpretar` | Regras explícitas que geram uma especificação verificável. Se falta algo, ela **pergunta** | **simulado** | Joana (ChatGPT) e Joana integral do D1 |
| 3. Maestro distribui | `maestro.rodada` / `conferirEntrega` | **Código real do D1 @040253f**: `distribuir`, E-1..E-7, FS-9 | **componente real no laboratório** | O mesmo código, com as fontes reais |
| 3b. Central emite a ordem | `central.emitir/fase/painel` | Ordens `ORD-…`, uma por chave (para \| tarefa \| finalidade) | **simulado** | `pts_central` / `ordem_emitir` |
| 4. Desenvolvedor executa | `desenvolvedor.executar` | Muda o CSS de verdade num git local. Commit no ramo `entrega/<ordem>` e linha `ENTREGA:` | **simulado** | Agente executor (ponte-v2) |
| 5. Auditor verifica | `auditor.auditar` | A-1..A-5: ponta do ramo, diff restrito, estilo computado, demais elementos idênticos, contraste. Grava o `PARECER:` vinculado | **simulado** | Auditor independente (D3) |
| 6. Prévia | `previa.gerar` | Chromium local: antes e depois, e um manifesto com o sha256 de cada imagem | **simulado** | Prévia do Solutions (D6/D7) |
| 7. Renato decide | `fluxo.decidir()` + `decisao.registrar` | Decisão ligada à **prévia, à ordem aprovada e ao commit**, com uma linha PTS (formato FS-9) | **simulado** | `pts_hml.decisoes` |

Para trocar um simulador pelo componente real, basta passar outro objeto com as mesmas funções e a `origem` certa. O fluxo não muda. O F-17 prova isso trocando o Maestro real pelo simulado.

Cada evento do diário traz a sua origem: `simulado`, `componente_real_laboratorio` ou `orquestrador`. Nenhum evento tem origem `real`, e o F-18 confere isso.

## Regras do orquestrador (`fluxo.mjs`)

- **Não decide no lugar de ninguém.** A Joana interpreta, o Maestro escolhe quem faz e quem audita, e o auditor aprova ou pede correção. Só o Renato encerra, e quem fecha a demanda é o Maestro.
- **Estado gravado a cada ação.** A gravação é atômica e há uma **trava**, para que só uma execução rode por vez. Depois de uma queda, outro processo retoma do ponto onde o anterior parou.
- **Duplicidade.** Não se duplicam pedido (mesma chave ou mesmo texto em 10 min), ordem (Central idempotente e Maestro do D1), commit (o dev reaproveita o ramo da ordem), prévia (manifesto por commit) nem decisão ou linha PTS.
- **Falha transitória.** Tenta de novo até 3 vezes e depois marca a ordem como **impedida**, com aviso à Joana. Uma falha definitiva já marca **impedida** na hora. Nada é dado como entregue.
- **"APROVO" escrito na conversa não decide.** O Renato só recebe a explicação de onde aprovar. Também é recusada a decisão sobre outra prévia, de outra pessoa ou sem aprovação do auditor.

## Resultados (`../saidas/sol20-botao-01/`)

O teste completo passou em **26 de 26** cenários. O adaptador da prévia passou em **8 de 8**. A contraprova pegou **14 de 14** regras.

| Teste | Cenário |
|---|---|
| F-01 | Caminho completo pelas 7 etapas. O diff tem só 2 linhas no `.bt-consultar`. Antes: `rgb(107, 114, 128)`, 40px. Depois: `rgb(29, 78, 216)`, 48px. O contraste do texto é 6,7:1. A prévia tem os sha256 conferidos. A decisão leva à demanda encerrada |
| F-02 | Pedido repetido, pela mesma chave ou pelo mesmo texto, gera 1 pedido e 1 ordem |
| F-03 | Pedido ambíguo: a Joana pergunta e nada é distribuído. Com a resposta, o fluxo segue |
| F-04 | Joana indisponível 2 vezes: o pedido fica guardado e é interpretado depois |
| F-05 | Ninguém disponível: o Maestro do D1 não emite ordem e avisa a Joana. Quando a janela abre, distribui uma vez |
| F-06 | O dev cai antes do commit e o trabalho é retomado no mesmo ramo, com 1 commit. Se cai 3 vezes, a ordem fica impedida e a Joana é avisada |
| F-07 | Cor errada (#1D4ED9): o auditor pede CORRIGIR (A-3), a correção volta ao autor, a 2ª auditoria aprova e a prévia mostra só o commit aprovado |
| F-08 | Mudança em outro elemento (título): o auditor pede CORRIGIR por A-2 e A-4 |
| F-09 | Conclusão sem a linha `ENTREGA:`: o Maestro do D1 (E-1) põe a demanda em decisão, sem auditoria |
| F-10 | O auditor cai: a auditoria é retomada e sai 1 parecer |
| F-11 | A prévia falha: nada é apresentado e nenhuma decisão é aceita. Esgotadas as tentativas, a Joana é avisada |
| F-12 | Não encerram: "APROVO" escrito, decisão sobre outra prévia, decisão de outra pessoa, decisão forjada sem prova PTS (FS-9) e decisão forjada com outro commit (F-3 do D1). A decisão válida encerra, e repeti-la cria 1 linha PTS |
| F-13 | O Renato rejeita: a demanda vai para decisão da Joana e não encerra |
| F-14 (×7) | Queda do orquestrador depois de cada ponto (interpretar, rodada, emitir, dev, auditor, prévia, decisão): outro processo retoma, e no fim há 1 ordem por finalidade, 1 commit, 1 prévia e 1 linha PTS |
| F-15 | 3 processos ao mesmo tempo: o pedido vira 1 só, e sem espera 2 saem "ocupado". Com espera, rodam em fila sem duplicar |
| F-16 | Duas mensagens diferentes ao mesmo tempo (Consultar e Limpar): duas demandas, executores diferentes (D7 e D8), ambas encerradas |
| F-17 | Portas substituíveis: o caminho funciona com o Maestro simulado. Porta fora do contrato é recusada |
| F-18 | Separação entre simulado e real: origem por porta e por evento, e nenhum componente real em operação |
| F-19 | Falha definitiva (o botão "Exportar" não existe): a ordem fica impedida na hora, com aviso à Joana, sem auditoria nem prévia |

Tempo **no laboratório** (simulado, não é medida da operação real): cerca de 3,3 s do pedido até a prévia e cerca de 0,04 s da decisão ao encerramento. Os tempos reais vão depender da Joana real, dos agentes e da auditoria.

## O que falta para o teste real (fora do escopo desta ordem)

1. **Joana real.** A interpretação precisa devolver a mesma especificação estruturada: alvo, mudanças e valor computado esperado. Hoje a Joana responde em texto.
2. **Central/PTS reais.** Emitir a ordem (`ordem_emitir`) e ler as fases. A ponte do D8 (`canal-d4/integracao-maestro/`) já faz isso no laboratório PG16.
3. **Executor real.** Agente com o repositório do app real no escopo do Registro (classe `execucao`).
4. **Auditor real (D3).** Pode reaproveitar as conferências A-1..A-5 como roteiro.
5. **Prévia do Solutions.** Tem de gerar o manifesto (sha256) que a decisão cita.
6. **Decisão na PTS real.** Linha `pts_hml.decisoes` do Renato (FS-9). O vínculo com a prévia (sha256) é uma proposta do D8: o FS-9 atual não tem esse campo.

## Adaptador da prévia do Maestro (ALTERACAO-MAESTRO/1)

Ordem da Joana de 22/12: implementar o adaptador de leitura da prévia do Maestro conforme a entrega do D7 `83f6ccd` (`alteracoes-maestro/CONTRATO-DADOS.md`), a partir deste piloto.

A tela "Alterações do Maestro" do D7 roda **sem alteração**. `adaptador-previa/alheios-d7.mjs` lê os arquivos do commit, confere cada blob e os grava em `.alheios-d7/<commit>/` (fora do git). A página `integracao-d8.html` carrega os scripts do D7 na mesma ordem e injeta o adaptador.

| Arquivo | Papel |
|---|---|
| `adaptador-previa/adaptador-maestro.mjs` | Monta a leitura ALTERACAO-MAESTRO/1 a partir do estado do Maestro (D1, hash conferido), da central, do git e dos pareceres. Refaz cada tela a partir do commit e compara com a cópia guardada. `conferirNoServidor()` refaz as telas de uma leitura recebida |
| `adaptador-previa/vinculo-previa.js` | Formato `VINCULO-PREVIA-D8/1` e `conferir()`, usado no navegador e no servidor |
| `adaptador-previa/adaptador-navegador.js` | `window.MAESTRO_ADAPTADOR = { ler }`, **sem `enviar`**: a tela fica "Somente leitura" |
| `adaptador-previa/servidor-lab.mjs` | Servidor do laboratório (127.0.0.1). Só GET; não existe rota de decisão |
| `adaptador-previa/demo-previa.mjs` | Demonstração do fluxo integrado |

### Mapeamento para o contrato
- `demanda` = demanda do Maestro; `ciclo.situacao` segue o MAESTRO-CICLO/2 (pendente, em_execucao, entregue_aguardando_auditoria, em_auditoria, aprovada_pelo_auditor, aguardando_renato, encerrada).
- `anterior` = tela do commit base; `propostas[]` = uma por entrega das ordens de execução da demanda (a última é a vigente). O `html` é o `index.html` do commit com o `estilo.css` embutido, sem script; largura 1280.
- `pedido[]` = propriedades interpretadas pela Joana no seletor `#btConsultar`.
- `parecer` = cabeçalho PARECER do arquivo do auditor; `decisao` = decisão registrada (no laboratório, a porta simulada).
- `historico[]` = eventos do fluxo, com a origem marcada (simulado ou Maestro D1).

### Vínculo (`leitura.vinculo`)
Demanda, tarefa, pedido, ordem de execução, ramo, commit, base, auditoria (ordem, resultado, commit, auditor, rodada, arquivo e sha256 do parecer), versões (contrato, tela D7, Maestro D1, adaptador, nº da proposta) e integridade (sha256 de cada tela, manifesto da prévia do D8 e um **selo** sobre a leitura inteira).

### Recusas testadas
| Caso | Quem barra |
|---|---|
| Cópia guardada da prévia alterada | Adaptador (refaz a tela do commit) |
| Tela, sha256, parecer ou histórico alterados no caminho | Navegador (`conferir`: sha256, vínculo, selo) |
| Leitura forjada por inteiro (selo refeito) | Só o servidor (`conferirNoServidor`); o navegador não tem como saber |
| Resposta de outra demanda; vínculo de outra demanda | Navegador |
| Entrega de outra demanda dentro do estado do Maestro | Adaptador (a entrega não vem de uma ordem da demanda) |
| Estado do Maestro adulterado; demanda inexistente | Adaptador |

### Limites e o que falta (lista "Falta definir" do D7)
- **Origem do html**: resolvida no laboratório (o adaptador gera a tela a partir do commit). No real, depende de onde a prévia será guardada (D8 com D1).
- **Rota autenticada para `enviar()` e registro na PTS**: não implementada de propósito (somente leitura). Quando existir, ela precisa chamar `conferirNoServidor()` antes de aceitar uma decisão (D8 com D4).
- **Autorização de publicação na PTS**: D4, com decisão do Renato.
- O selo não é assinatura: ele detecta alteração acidental ou parcial no caminho, não uma falsificação completa. Quem garante é o servidor.

## Decisão segura (DECISAO-MAESTRO/1 do D4)

Ordem da Joana de 22/12, 13:21Z. Documento completo: [`decisao-d4/DECISAO-SEGURA-D8.md`](decisao-d4/DECISAO-SEGURA-D8.md).

- A decisão do Renato passa pela **Central do D4 @825bd24**, com código real no laboratório:
  - `apresentar` (selo de 10 min e um uso);
  - `decisoes` (assinatura pela passkey fictícia);
  - `conferir` e `situacao`.
- O envio sai da **tela congelada do D7 @83f6ccd** pelo cliente do próprio D4.
- `portas/decisao-d4.mjs` liga o fluxo à Central. `decisao=d4` em `montarLaboratorio`, ou `D8_DECISAO=d4`. Sem isso, a decisão continua simulada como antes.
- Correções CA na camada do D8: CA-1, CA-3, CA-4, CA-6, CA-7, CA-8, CA-9 e CA-10.
- Aprovação que cai por commit, prévia ou parecer alterados derruba a autorização.
- Recuperação depois de queda: decisão gravada na Central e perdida no D8 é **recuperada**, não decidida de novo.
- Autorização registrada **não** é publicação. A Central diz `publicada`, o D8 e a tela dizem `autorizada`, e a publicação simulada é um passo separado.
- Resultados:
  - D-01..D-07: 7/7;
  - suíte do D3: 31 OK, com todas as regras do D8 (as falhas são do D1: CA-5);
  - contraprova: 21 regras;
  - piloto: 26/26;
  - prévia: 8/8.
- Saídas em `../saidas/sol20-botao-01/decisao-d4/`.
- Joana RC2 (D1 @a05bed8): aceite com ressalvas em [`../canal-d4/integracao-d1d4d7/ACEITE-RC2-D8.md`](../canal-d4/integracao-d1d4d7/ACEITE-RC2-D8.md).

## Assinatura do Maestro (D7 @f1644d3 + D4 @f977c0e)

Ordem da Joana de 22/12, 15:03Z. Documento completo: [`assinatura-d7/ASSINATURA-D7-D4.md`](assinatura-d7/ASSINATURA-D7-D4.md).

- A tela de assinatura do D7 (sem alteração) aprova e autoriza pela Central do D4. A ligação do D8 entra no lugar da simulação do D7 só no servidor do laboratório.
- A publicação é feita em passos, cada um idempotente:
  1. início;
  2. junção **simulada** ao main do git local;
  3. comprovação pela Central do D4 (`POST /maestro/publicacao`);
  4. conferência do site do laboratório.
- `fluxo.estadoPublicacao(demanda)` separa aprovação, autorização, início, main e site.
- Novo ajuste e Desistir ficam ocultos até o contrato complementar do D4.
- A Central padrão do laboratório passou a ser o D4 `f977c0e`. `D4C=825bd24` volta à anterior.
- Saídas em `../saidas/sol20-botao-01/assinatura-d7/`.
