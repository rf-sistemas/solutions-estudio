# SOL20-BOTAO-01 — 1º teste completo de desenvolvimento autônomo pelo Solutions (D8, 22/12/2026)

Ordem da Joana: Demanda 20, SOL20-BOTAO-01. Cenário fictício: o botão **Consultar** passa de cinza para azul **#1D4ED8**, e a altura vai de **40 para 48 px**.
Este trabalho é um **teste executável** e uma **demonstração** do fluxo inteiro. Ele usa simuladores locais substituíveis no lugar dos componentes que ainda estão em desenvolvimento.

O que **não** foi feito:
- Nenhum arquivo do D1 (nem de outro dev) foi alterado.
- Nenhum banco compartilhado foi usado.
- Sem merge, implantação ou despesa.
- A validação do D2, que foi abortada, não foi retomada.

## Como rodar

| Comando (na raiz do repositório) | O que faz |
|---|---|
| `bash estudio-integrado/sol20-botao-01/bin/rodar.sh` | Teste completo: 25 cenários, cerca de 85 s |
| `… rodar.sh --saida <pasta>` | O mesmo, gravando `testes.txt` e `evidencias.json` |
| `… rodar.sh --demo <pasta>` | Demonstração: `demonstracao.html` (página única, com imagens), `.md`, `.json` e a prévia |
| `… rodar.sh --contraprova` | Desliga uma regra por vez e confere que o teste dela falha |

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

O teste completo passou em **25 de 25** cenários. A contraprova pegou **7 de 7** regras.

| Teste | Cenário |
|---|---|
| F-01 | Caminho completo pelas 7 etapas. O diff tem só 2 linhas no `.bt-consultar`. Antes: `rgb(156, 163, 175)`, 40px. Depois: `rgb(29, 78, 216)`, 48px. O contraste do texto é 6,7:1. A prévia tem os sha256 conferidos. A decisão leva à demanda encerrada |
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
