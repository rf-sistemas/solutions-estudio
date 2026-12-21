# Etapa 8 · Marcações e voz viram demandas estruturadas (protótipo e simulação)

Demanda nº 20, etapa 8. Ramo `claude/d6-etapa8-demandas`, criado a partir da candidata `fc5bddd` (que fica intacta).
**Somente protótipo e simulação:** IA própria (IAP), Joana, Maestro, servidor do D4 e servidor de aprovações (C-2) são simulados
no próprio navegador. Nada sai do aparelho, nada é publicado, nenhuma despesa. Dados fictícios (revisão `REV-0008`, telas da
etapa 5).

Abrir: `aprovacao-visual/demandas/index.html` (servido a partir da raiz do repositório) ou a prévia privada
https://claude.ai/artifact/DKkcAKpc4Ci22JuC3DMnrF (montada com `demandas/montar-previa.sh`). Na barra de cima:

- **▶ Demonstração** roda os 8 passos com avisos. A rodada 1 volta parcial (só “Confirmar chegada”), o Renato pede correção com
  nota, o Maestro encaminha a rodada 2 e a demonstração para no passo 8 para o Renato aceitar.
- **📋 Teste P-07** traz o roteiro manual com ✓ OK / ✗ Falhou e observação, guardado no aparelho, e “Copiar resultado”.
- **↺ Recomeçar** volta ao começo. O seletor troca entre Renato (revisor), Bruno (desenvolvedor, fictício) e Carla (leitura, fictícia).
- **📁 Áudio do aparelho** (passo 2) usa o gravador do tablet quando o microfone direto não está liberado, como dentro da prévia.

Guia de integração para o D4 e o D7: [`INTEGRACAO-D4-D7.md`](INTEGRACAO-D4-D7.md).

## O fluxo (8 passos) e onde cada um está

| # | Passo | Quem | Como foi feito | Regra que o teste prova |
|---|---|---|---|---|
| 1 | Renato marca a tela | revisor ou desenvolvedor | observações da etapa 1 (`aprovacao-core`) escolhidas por caixa; arrastar na tela cria uma nova | observação só entra em uma demanda (409) |
| 2 | Grava ou escreve a orientação | revisor ou desenvolvedor | texto até 2000 caracteres (contador; nada é cortado) e/ou áudio pelo contrato da etapa 6 | áudio forjado, cortado ou não-áudio = 400/415/422/409 |
| 3 | IA própria transcreve com consentimento | IAP (simulada) | janela “Agora não / Só desta vez / Sempre”, escopo aparelho ou servidor | sem consentimento = 403 registrado; “só no aparelho” recusa servidor; “só desta vez” vale 1 vez |
| 4 | Joana organiza a solicitação | Joana (simulada) | título, descrição com a localização de cada marcação, critérios de aceite, prioridade e destino (D4/D6/D7/D8) | sem IA, a orientação escrita segue sozinha |
| 5 | Renato revisa e aprova | só revisor | campos editáveis; aprovar grava o hash do conteúdo e pede o recibo assinado do servidor C-2 | editar depois de aprovar derruba a aprovação; hash velho = 409 |
| 6 | Maestro encaminha | Maestro (simulado) | no D4 simulado, a guarda do C-2 só deixa passar a última decisão aprovada deste mesmo conteúdo | sem aprovação = 428; outro conteúdo ou revogada = 409 |
| 7 | A correção volta à marcação original | equipe (simulada) | andamento, impedimento e entrega (commit de 40 dígitos + hash da nova tela), ligados às observações nº 1, 2, 3 | entrega sem commit ou com a mesma tela = recusa |
| 8 | Comparação antes e depois | revisor (decide) | `comparacao-core` (etapa 5) diz, por marcação, se a região mudou e o que mudou fora delas; Aceitar ou Pedir correção (nota obrigatória) | correção volta ao Maestro como rodada 2 |

## Reaproveitamento (nada foi reescrito)

| Componente existente | Uso na etapa 8 |
|---|---|
| `prototipo/aprovacao-core.js` (etapas 1–4) | revisão, observações numeradas, papéis |
| `anexos/integridade-anexos.js` (etapa 6) | contrato do áudio, SHA-256 dos bytes, cadeia do registro |
| `comparacao/comparacao-core.js` + `telas-ficticias.js` (etapa 5) | antes × depois e as telas fictícias da agenda |
| Canal Joana do D4 (`demandas/d4/canal-joana-d4.mjs`) | cópia literal do D4 `9835cf8`, hash conferido (ver `d4/ORIGEM.md`); o protótipo fala com ele por um servidor D4 simulado com a mesma API do `cliente-estudio` |
| Identidade visual do Solutions | mesmas variáveis de cor, fonte e alvos de 44 px das etapas anteriores |

Arquivos novos: `demandas-core.js` (núcleo, formato `sol.demanda-visual/1`), `simulacao/` (IAP, Joana, Maestro e servidor D4 simulados),
`c2/` (proposta do C-2), `index.html` (tela).

## C-2 · histórico persistente de aprovações

Proposta de contrato em [`c2/CONTRATO-C2-APROVACOES.md`](c2/CONTRATO-C2-APROVACOES.md): quem decide vem do login (nunca do corpo),
lista fechada de campos, só revisor cadastrado decide, idempotência, recibo assinado pelo servidor (ECDSA P-256), histórico só de
inserção e guarda do Maestro no D4. SQL proposto em `c2/c2-aprovacoes-proposta.sql`, **ensaiado só num PostgreSQL 16 descartável**
(`c2/ensaiar-sql-c2.sh`, saída em `saidas/saida-ensaio-sql-c2.txt`). Nenhum banco real foi tocado.

## Limites da simulação (o que seria real depois, e de quem é)

- **IAP:** a transcrição é uma tabela fixa por hash do áudio. Real = `ia/cliente-ia-solutions.js` (D4), custos do D4 `52817ca`.
- **Joana e Maestro:** regras simples por palavras-chave. Reais = D4.
- **C-2:** servidor em memória; a chave some ao recarregar. Real = rota e tabelas do D4 no Supabase, depois de aprovadas.
- **Canal D4:** dois pontos de compatibilidade (uma conversa por pessoa+projeto; campo `hash` do anexo), descritos no contrato C-2.
- **Integração na SOL:** não há patch nesta etapa. Proposta em `INTEGRACAO.md` §15.

## Testes

| Suíte | Resultado | Saída |
|---|---|---|
| `teste/demandas.test.mjs` (núcleo, C-2, canal D4) | 12/12 | `saidas/saida-demandas-nucleo.txt` |
| `teste/demandas-e2e.mjs` (Chrome: botões, papéis, 2 rodadas, P-07, áudio do aparelho, tablet deitado e em pé, Dell 1366×768) | 11/11 | `saidas/saida-demandas-e2e.txt`, `imagens/e8-*.png` |
| Ensaio SQL C-2 (PostgreSQL 16 descartável) | OK | `saidas/saida-ensaio-sql-c2.txt` |
| Mutações (M201–M220 novas) | 142/142 | `saidas/saida-mutacoes.txt` |
| Regressão das suítes das etapas 1–7 e correções | todas passam | sem mudança em arquivos existentes, exceto `teste/mutacoes.sh` |

Pendência física: **P-07** em `PENDENCIAS.md`.
