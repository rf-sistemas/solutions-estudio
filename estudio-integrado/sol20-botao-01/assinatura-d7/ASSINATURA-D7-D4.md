# Assinatura do Maestro: tela do D7 @f1644d3 ligada ao servidor do D4 @f977c0e

Ordem da Joana de 22/12, 15:03Z, "Integração da assinatura atualizada do Maestro":
- base: entrega do D8 `dcae64d`;
- D4 atualizado: `f977c0e` (ramo `claude/d4-estados-publicacao`);
- D7 atualizado: `f1644d3` (ramo `claude/d7-assinatura-passkey`).

Escopo e limites:
- Só laboratório, com dados fictícios.
- Sem HML, merge real, implantação ou despesa.
- Nenhum arquivo do D1, D4 ou D7 foi alterado. Os três são lidos dos commits fixados.

## 1. O que foi reaproveitado e o que é novo

Reaproveitado da entrega `dcae64d`, sem mudança de comportamento:
- o fluxo do D8 (CA-1..CA-10);
- a porta da Central do D4;
- o laboratório.

Os testes D-01..D-07 passam iguais sobre o D4 `f977c0e` (7/7). O D4 declara o DECISAO-MAESTRO/1 preservado: o cliente é idêntico byte a byte ao do `825bd24` e ao que o D7 copia (sha256 `a7bccd80…`).

O que é novo:

| Arquivo | O que faz |
|---|---|
| `assinatura-d7/ligacao-d4.mjs` | Entra no lugar de `assinatura-maestro/simulacao.mjs` **só quando servido pelo laboratório do D8**, com a mesma forma (`criarSimulacao`, `PEDIDO`, `LARGURA`). A porta vai ao servidor do D8, a assinatura usa a passkey fictícia do D4 e não há `depois`. Esconde o painel "Simulação" e desliga os cenários por endereço (`#aprovada` …). |
| `assinatura-d7/servidor-assinatura.mjs` | Serve a tela do D7 @f1644d3 (conferida pelo blob) e as rotas `/lab/d4/apresentar`, `decidir`, `conferir` e `situacao` no formato `{status, corpo}` que o D7 espera. `apresentar` e `decidir` passam pelo fluxo do D8 (relê ramo, prévia e parecer) e depois pela Central do D4. |
| `portas/publicacao-lab.mjs` | Junção **simulada** ao main do git local (normal ou squash), implantação do site do laboratório e conferência do site arquivo por arquivo. |
| `fluxo.mjs` (D8-SOL20-FLUXO/3) | `publicar()` passa a ter etapas gravadas e idempotentes, com `comprovar()` e `estadoPublicacao()`. O ciclo continua uma publicação interrompida. |
| `portas/decisao-d4.mjs` | `publicacao()` → `POST /pts/v1/maestro/publicacao` do D4 (comprovação). |
| `bin/central-d4.sh` | O padrão passa a ser o D4 `f977c0e`. `D4C=825bd24` roda sobre a entrega anterior. |

## 2. Os sete itens

1. **Reaproveitamento:** só as diferenças foram desenvolvidas. Piloto 26/26, prévia 8/8 e decisão D-01..D-07 7/7 continuam passando.
2. **Tela do D7 no servidor do D4:** aprovar e autorizar saem da tela de assinatura do D7, sem alteração, e passam pela Central do D4 de verdade (S-01).
3. **Comprovação depois da junção simulada:**
   - A junção do commit autorizado ao main acontece no git do laboratório.
   - O D8 então pede a comprovação à Central (`POST /maestro/publicacao`). A Central lê o main e só então grava `publicada`.
   - Na tela, "Publicação concluída" só aparece depois disso.
   - Por squash, o commit é outro: a Central responde 409 "não está no main" e o D8 não declara nada (S-02, S-03).
   - O servidor do D8 repete a consulta de comprovação sempre que a tela pergunta a situação com uma publicação em andamento.
4. **Cinco passos separados** (`fluxo.estadoPublicacao`, também em `situacao.d8_publicacao`):

   | Passo | Quem registra |
   |---|---|
   | aprovação | assinatura do Renato, na Central |
   | autorização | 2ª assinatura; a Central guarda `publicacao_autorizada` |
   | início da publicação | D8 |
   | incorporação ao main | **Central do D4**, por comprovação |
   | disponível no site | D8, conferindo o site do laboratório |

   Os horários ficam em ordem (S-02).
5. **Novo ajuste e Desistir ocultos:** a ligação não fornece `depois`, então o D7 não mostra as opções (A-11 dele). O endereço `#aprovada` também não assina nada (S-01, S-08).
6. **Testes:**
   - **Expiração** (S-04): vencida na tela, ela fecha sozinha. Vencida no servidor, a Central recusa com 409 "venceu". Nada é registrado, e abrir de novo funciona.
   - **Interrupção e recuperação** (S-05, S-05b):
     - Se a resposta se perde, "Tentar de novo" repete o mesmo envio e a Central responde 200 repetida (1 decisão).
     - Se o processo cai depois do início ou da junção, o ciclo seguinte continua sem juntar duas vezes.
   - **Alteração de versão** (S-06): commit novo depois de aprovar derruba a aprovação na Central e na tela. Autorizar e publicar ficam impossíveis.
   - **Histórico** (S-07): aprovação, autorização e conclusão aparecem em ordem e com a versão.
7. **Demonstração para o Galaxy:**
   - `saidas/sol20-botao-01/assinatura-d7/demonstracao-assinatura.html` é uma página única com as 8 telas em 1205×753 (e uma em pé, 753×1205), os cinco passos e as evidências.

## 3. Resultados

| Conjunto | Resultado |
|---|---|
| Assinatura S-01..S-08 (tela D7 + Central D4) | 9/9 |
| Decisão segura D-01..D-07 sobre o D4 f977c0e | 7/7 |
| Piloto / prévia | 26/26 / 8/8 |
| Contraprova | 25/25 (21 anteriores + 4 novas: comprovação, início ≠ main, junção repetida, cenário por endereço) |
| Suíte CONTRATO-ALVO/1 do D3 sobre o D4 f977c0e | 31 OK (todas as do D8); FALHA PRJ-1/PRJ-3 e 4 SEM PROVA, do D1, como antes |

## 4. Como rodar

```bash
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --assinatura [pasta]          # S-01..S-08 (~85 s)
bash estudio-integrado/sol20-botao-01/bin/rodar.sh --demo-assinatura <pasta>     # demonstracao-assinatura.html/.md
```

## 5. Limites e pendências

O que é real e o que é simulado:
- **Real no laboratório:** Central do D4 `f977c0e` (código e SQL), Maestro do D1 `040253f` e tela do D7 `f1644d3`.
- **Simulados:** passkey (a chave de teste do D4; a folha "Confirme no tablet" do D7 continua no caminho), sessão, GitHub (git local), a junção ao main, o site e o relógio do servidor no teste de prazo vencido (o prazo é recuado no banco descartável).

Pendências de outros donos:
- **Início da publicação na tela:** o D7 só mostra "A publicação começou" pelo `depois`, que precisa ficar desligado. O D8 informa o início em `situacao.d8_publicacao`, que a tela ignora. **D4/D7**: o contrato complementar pode trazer o início.
- **Site:** a Central do D4 não confere o site (ESTADOS.md). "Disponível no site" é do D8 e, aqui, é o site do laboratório.
- **Comparação depois da autorização:** a tela do D7 não remonta a comparação depois de autorizada (não pede nova prévia), então o quadro fica vazio. Observação para o **D7**.
- **Passkey real:** só em `rf-sistemas.github.io`, com autorização (pendência já registrada pelo D7).
