# Maestro · fase 3 — padrão ENTREGA, conciliação e ciclo completo (D1, 21/12/2026)

**Situação:** desenvolvido e testado. Nada foi implantado ou acionado, o HML não foi alterado e não houve despesas. A v18 e a comunicação automática (v0.2) não foram tocadas.

**DS-A1 a DS-A5 e DS-B1 a DS-B4:** o parecer do D3 com esses itens não foi encontrado em nenhum ramo do solutions-estudio ou do solutions-tests, nem na PTS ou no Estúdio (busca feita só com leitura). Esses itens entram quando o texto ou o commit do parecer chegar. Este pacote cobre o que não depende dele.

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
| 10 | Recalcular não gera nada novo |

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
