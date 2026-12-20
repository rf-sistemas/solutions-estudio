# Estúdio integrado, primeira versão (Demanda nº 20, 2ª missão, D8)

Ambiente isolado. Sem produção, banco real, credencial, merge, implantação, despesa ou publicação. Todos os dados são fictícios.

## Como abrir

- Direto do repositório: abrir `estudio-integrado/index.html` por um servidor local na raiz do repo (ex.: `python3 -m http.server`), em `/estudio-integrado/`.
- Prévia completa, com os painéis do D7 para a aprovação visual: `node estudio-integrado/bin/montar-previa.mjs /tmp/previa` e abrir `/tmp/previa/index.html` por um servidor local.
- Atalhos: `?novo=1` (zera o ambiente), `?como=func01` (entra como a pessoa), `?vista=projeto&projeto=agenda`, `?paineis=0` (sem os painéis do D7), `?d6=1` (marcação do D6 e, no código @a5df514, navegar, capturar, colar e trazer prints, com SHA-256 dos bytes).
- Compatibilidade com a SOL v11, o D6 e o D4: `COMPATIBILIDADE-V11-D6-D4.md`.
- **Canal da Joana verdadeiro (D4 @be0b5be) em laboratório:** `?canal=d4` (banco v3 no PGlite do navegador). Ver `canal-d4/LEIA-ME.md`; encaixe proposto para a v14 do D7 em `canal-d4/encaixe-sol/ENCAIXE-D7.md`.

## O que foi feito, item por item da missão

| Item | Onde | Prova |
|---|---|---|
| 1. Identidade visual preservada | `sol-v10.css` é o `<style>` da SOL v10 sem mudar um byte (`bin/extrair-css-v10.sh`); `integrado.css` só acrescenta | E01 confere SHA-256 e as cores do topo |
| 2. SOL v10 do ec0bc55 | mesma estrutura de tela da v10 (`.app`, `#lado`, `.chatcol`, `#devp`, `#btDev`); publicação continua travada | E01, I10 |
| 3. Painéis do D7 (57d6a35 = SOL v11) | `encaixe-d7.js` carrega o componente do próprio D7, ligado por padrão como na SOL v11 (`?paineis=0` desliga); nada copiado | E09, E10 |
| 4. D6 (código definitivo @1922bd5, guia a8471a0; ponte e adaptador iguais aos do e94c52e) | com `?d6=1`, a ponte, o adaptador e a captura do próprio D6; `encaixe-d6.js` só converte o plano do D6 para a fila do D8, **desligado** | E07, E12–E16, I12 |
| 5. Contrato visual com o D4 | `CONTRATO-VISUAL-D4.md` e `canal-joana.js` (só contrato e adaptador simulado) | I13 |
| 6. Fluxo completo | seleção do projeto, conversa com a Joana, envio de demanda, protocolo, anexos e prints, linha do tempo, prévia, correções, testes e aprovação | E02–E07, I02–I11 |
| 7. 10 funcionários simultâneos | `bin/simular-10.mjs` (Node, 100 sementes) e a vista Simulação (10 telas reais em paralelo) | I14, E11 |
| 8. Queda de internet e recarga | fila de saída gravada antes do envio, chave de idempotência, rascunhos e formulários guardados a cada tecla | E05, E06, I07, I08, I08b |
| 9. Tela cheia em tablet e computador | botão de tela cheia, moldura de computador, tablet e celular na prévia, leiaute de tablet | E10 |

## Como a preservação funciona

1. Toda ação (mensagem, demanda, teste, correção) vai primeiro para a **fila de saída** no aparelho, com uma chave única. Só depois é enviada.
2. O item só sai da fila depois da resposta do servidor. Se a página cair no meio, a recarga reenvia a **mesma chave** e o servidor devolve a mesma resposta, sem executar de novo.
3. Texto e anexos ainda não enviados ficam no **rascunho** por pessoa e por projeto. O formulário de demanda também.
4. Anexos e prints ficam no IndexedDB do aparelho, endereçados pelo SHA-256 (no servidor real: armazenamento do projeto).
5. Demanda criada a partir de uma proposta da Joana tem identificador derivado da proposta: clicar duas vezes não cria duas.

## Mudança no núcleo da 1ª missão

`MAX_USUARIOS_ATIVOS` passou de 10 para **11** (10 funcionários + o Renato ao mesmo tempo). O teste F15 foi ajustado. Também entraram no núcleo: anexos validados, protocolo da demanda (`AGD-20261221-0001`), `anexar` e `aplicar` idempotente.

## Simulado neste ambiente

A Joana, os agentes (dev1-claude, dev-b), o parecer do D3 e a passkey do Renato são simulados. O servidor é simulado sobre o armazenamento do navegador, com trava (Web Locks) para várias telas ao mesmo tempo.

## Testes

```
node --test estudio-integral/teste/fluxo.test.cjs          # núcleo (1ª missão)
bash estudio-integral/teste/mutacoes.sh                    # mutações do núcleo
node --test estudio-integrado/teste/integrado.test.cjs     # servidor, fila, encaixes, contrato, 20 sementes de 10 pessoas
node estudio-integrado/bin/simular-10.mjs 100              # 100 sementes de 10 pessoas simultâneas
bash estudio-integrado/teste/mutacoes.sh                   # mutações da versão integrada
node estudio-integrado/teste/tela-e2e.mjs --imagens estudio-integrado/imagens   # Chrome (Node 22)
bash estudio-integrado/canal-d4/bin/rodar-testes.sh                           # canal do D4: Postgres 16 descartável + PGlite
node estudio-integrado/canal-d4/encaixe-sol/ensaiar-sol-v14.mjs                # encaixe na v14 do D7, numa cópia
```

Resultados desta entrega em `saidas/`.
