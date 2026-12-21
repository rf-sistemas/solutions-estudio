# Maestro · fase 3 — padrão ENTREGA, conciliação e ciclo completo (D1, 21/12/2026)

**Situação:** desenvolvido e testado. Nada foi implantado ou acionado, o HML não foi alterado e não houve despesas. A v18 e a comunicação automática (v0.2) não foram tocadas.

## 00. Parecer do D3 sobre 63a50e3 — FS-5 a FS-9 (21/12, tarde)

FS-1 a FS-4 e FS-10 já estavam resolvidos no `82592d5`: a Joana rodou os 10 testes, 10/10. Ficaram FS-5 a FS-9:

| Id | Correção |
|---|---|
| FS-5 | E-4 aceita só repositório de classe `execucao`; E-6 exige o ramo da própria ordem (`entrega/<código>`); E-7 exige que o commit seja a ponta do ramo quando há evidência do git. A trava SQL acompanha E-4 e E-6, com paridade no PG16 |
| FS-6 | sem mexer no arquivo do D4: `proximoPassoConferido` segura o passo do D4 quando a entrega está fora do padrão. Na origem: `PROPOSTA-D4-V1b.diff`, que é decisão do D4 |
| FS-7 | `auditadas-fora.json`: VJFB9R só é aceita com o parecer D3 existente e não vira ENTREGA (o D4 não reaudita); MRRZGC fica recusada até informarem o parecer |
| FS-8 | a conciliação usa a última citação "commit X" e exige a ponta do ramo (contido não basta). As 14 reais continuam conciliadas |
| FS-9 | encerramento, decisões do Maestro e aceite das conciliações exigem prova verificável. Para o piloto, a prova é a linha da PTS decidida por `renato.couto` |

Provas: ciclo 12/12 (com CT-11 e CT-12), correções 10/10, fases 1 e 2 15/15 e 12/12. Contraprova FS: 20/20 (`saida-mutacoes-fs.txt`). Caminho do piloto: `PILOTO.md`. PR da regra: #16.

## 0. Parecer do D3 sobre 31e9626 — confronto e correções (21/12, tarde)

Os achados chegaram pela Joana. Cada um foi conferido contra o código da fase 3 (`63a50e3`). Onde o próprio Maestro (`distribuir`) não cobria, a correção foi feita nele, não só no demo.

| Achado | Como estava em 63a50e3 | O que mudou |
|---|---|---|
| DS-A1 interpretar CORRIGIR e APROVADO | só o passo do D4, no demo; o Maestro marcava a auditoria como concluída sem ler o parecer | o Maestro lê o PARECER vinculado (V-3 do D4): APROVADO → aprovada pelo auditor; CORRIGIR → demanda de correção; sem parecer, outra ordem ou outro commit → em decisão |
| DS-A2 nova auditoria por reentrega | `<id>-AUD` fixo: a 2ª entrega não abria auditoria | `<id>-AUD<n>` com `auditoria-<n>` e o commit novo |
| DS-A3 independência executor × auditor | só o último autor era excluído | a cadeia toda: autores de qualquer rodada não auditam; quem auditou não corrige; parecer do próprio autor → em decisão |
| DS-A4 dependência só após aprovação | liberada na entrega | liberada no encerramento (decisão do Renato); opção `liberarApos: "aprovacao_independente"` |
| DS-A5 estado entre ciclos | estado só em memória, conclusão reaplicável | `estado` versionado, salvo em texto com sha256 (`estado.mjs`), conclusão processada uma vez só, demanda reenviada não reinicia |
| DS-A6 disponibilidade real e vigente | coberta só no `maestro_sugestoes` (fase 2) | também no `distribuir`: retrato sem data, com mais de 10 min ou janela vencida → ninguém livre |
| DS-B1 sessões paradas | o silêncio do D4 virava só um rótulo | impedimento `sessao_parada` à Joana; a ordem continua reservada |
| DS-B2 dependências inválidas ou circulares | esperava para sempre | `validarDependencias`: inexistente, de si mesma ou circular → impedimento; quem depende delas também trava |
| DS-B3 execução sem papel | agente sem papel passava | sem papel → indisponível; tipo de ordem sem papel → impedimento `sem_papel` |
| DS-B4 impedida × ativa, reserva | já separado; faltava prova e motivo claro | prova isolada: agente livre para outra demanda, demanda reservada sem duplicar |

Provas: `correcoes-d3.test.mjs` 10/10 (um teste por achado); contraprova 26/26 (`saida-mutacoes-d3.txt`); fases 1, 2 e 3 sem regressão. Localização exata do reconhecimento da entrega para o D4: `PARA-O-D4.md`.

## 1. Padrão obrigatório da conclusão (`entrega.mjs`)

A conclusão de toda ordem `executar` (execução ou correção) termina com **uma** linha, sozinha:

```
ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha de 40 hexadecimais minúsculos>
```

- **Leitor:** é o `lerEntrega` do D4 (V-1), injetado. Não há um segundo leitor.
- **Conferências:** recusam com motivo (falha fechada).

| Regra | O que recusa |
|---|---|
| E-1 | conclusão sem a linha |
| E-2 | duas entregas diferentes (ambígua) |
| E-3 | linha "ENTREGA:" malformada: sha curto ou maiúsculo, rótulo em minúsculas, espaço não ASCII, caractere de controle |
| E-4 | repositório fora do `escopo.json` do Registro (D7); sem escopo também recusa |
| E-5 | ramo protegido nesse repositório (`main`, `od*`, `entrega/*` no maestro-canal) |

- **Onde a regra passa a valer:**
  - **Maestro:** `distribuir` usa `conferirConclusao`. Conclusão fora do padrão deixa a demanda em decisão, com o código do erro, e vai como impedimento à Joana. Não há reatribuição nem auditoria.
  - **Rotina do D1:** `docs/acionamento/dev1-rotina.md` ganhou a regra obrigatória, neste ramo. A rotina lê o `main` (ROTINA_REF fixo), então isso é proposta até o merge decidido pelo Renato.
  - **Central:** `sql/entrega_obrigatoria.sql` é a trava proposta para a op `fase` do `pts_central`, que o D4 mantém. Tem as mesmas regras do JS, com paridade provada no PG16 local sobre 16 casos. **Não foi aplicada.**

## 2. Conciliação das 14 conclusões antigas (`conciliacao.mjs`, `coletar-evidencias.mjs`)

- **Evidência real:** `ls-remote` dos repositórios do escopo mais os objetos do git (busca para uma pasta temporária, só leitura). O arquivo tem sha256 próprio.
- **Verificações:**

| Regra | O que confere |
|---|---|
| C-1 | ramo e commit citados na própria conclusão |
| C-2 | sha completo, ou sha curto único |
| C-3 | ramo em exatamente um repositório |
| C-4 | commit existe |
| C-5 | commit na ponta do ramo ou contido nele |
| C-6 | o ramo é o da própria ordem (`entrega/<código>`) |
| C-7 | o git não mostra autoria do D3 |

- **Resultado real:** **14 de 14 conciliadas**. Todo commit citado é a ponta atual do ramo `entrega/ord-…` da própria ordem, em rf-sistemas/solutions-estudio.
- **Formato da proposta:** `ENTREGA-CONCILIADA: … ordem=… evidencia=<sha256>`. Ela nunca é lida como "ENTREGA:" original.
- **Histórico:** intocado. A linha só vale depois do aceite da Joana ou do Renato, com o mesmo commit, e numa **visão em memória** do painel (`vistaConciliada`). Com o aceite, o passo do D4 numa tarefa real (MRRZGC) muda de `entrega-sem-vinculo` para `conferir-autoria`.
- **Limite declarado:** o git mostra "Claude"/"dev1-rotina" como autor, o que não distingue D1 de D3. A prova de autoria continua sendo a V-6 do D4, antes de encaminhar ao D3.

## 3. Ciclo completo (`ciclo.mjs`, `ciclo-demo.mjs`, `CICLO-DEMO.md`)

| Passo | O que acontece |
|---|---|
| 1 | Demanda nova; o Maestro sugere o D1 |
| 2 | O D1 executa (trabalhando) |
| 3 | Conclusão com ENTREGA real (`31e9626`); o Maestro reconhece e abre a auditoria para o D3 |
| 4 | Ordem auditar com `AUDITAR ENTREGA` (o texto vem do D4) |
| 5 | D3: **CORRIGIR** |
| 6 | Correção com nova ENTREGA real (`e22bd68`) |
| 7 | 2ª auditoria: **APROVADO**, vinculado à ordem e ao commit (aprovação independente) |
| 8 | Sem a decisão do Renato, a demanda fica `aguardando_renato` |
| 9 | Com a decisão (simulada) sobre a mesma referência e o mesmo commit, a demanda fica **encerrada** |
| 10 | Reenviar as 4 conclusões e a decisão não reaplica nada (estado salvo em texto entre os passos) |

Desde a correção do parecer D3, o próprio Maestro percorre o ciclo junto com o passo do D4 (coluna "Demanda (Maestro)" no `CICLO-DEMO.md`), com o estado salvo e recarregado a cada passo.

**Encerramento exige três coisas:**
- F-1: passo `fim-aprovado` do D4;
- F-2: decisão do **Renato** sobre a mesma referência;
- F-3: a decisão é sobre o mesmo commit auditado.

Decisão de outro commit, de outra referência, com rejeição ou de quem não é o Renato não encerra. O D3 nunca encerra sozinho.

## Provas

- `ciclo.test.mjs`: **10/10** (CT-1 a CT-10; o CT-10 é a paridade SQL × JS no PG16 local descartável).
- Contraprova: **24/24** regras desligadas e pegas (`saida-mutacoes.txt`).
- Regressão: fase 1 com 15/15 e fase 2 com 12/12.
- Dados reais (retrato do HML, evidência do git e relatório da conciliação) ficam só no solutions-tests (privado).
