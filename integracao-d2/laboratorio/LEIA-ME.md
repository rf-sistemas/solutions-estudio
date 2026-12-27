# D2 → Solutions Estúdio: integração em laboratório

ORD-20261227-0066YP86 · TSK-20261227-4B9KNZ · missão MIS-20261227-79FB62, etapa 1 de 4.
**Só laboratório: nada mesclado, publicado, instalado ou ligado.**

## O que é esta entrega
Um ramo só, a partir do `main` 19a62e4, com o que já existia em dois ramos separados e a prova de que funciona junto.

| Parte | De onde veio | Mudou aqui? |
|---|---|---|
| Pacote do D2 (identidade, SQL, credencial, rotina) | `claude/d2-integracao-estudio`, ec71f3f | não |
| Reserva de recursos na ponte, com C1 a C5 | `entrega/ord-20261227-nj695l52`, 12c488c | não |
| Teste integrado, prontidão e recuperação (`integracao-d2/laboratorio/`) | novo | — |

Os dois foram reaplicados sem conflito (`cherry-pick -x`, 7 commits). Fora desta pasta, nenhuma linha foi escrita nesta ordem.

## O que o teste integrado prova
Antes, a ponte do D2 e a reserva eram testadas com uma Central de mentira, que não conferia o selo. Aqui o caminho é o de verdade: `agente.mjs` → git → `executar.mjs` → função HTTP `pts-hml` → PostgreSQL com o SQL do D2 instalado e ligado → resposta cifrada → agente.

| Teste | O que mostra |
|---|---|
| LI-01 | O D2 inicia, abre, reserva, entrega, conclui e grava a nota; a Central aceita o selo `d2-hml` |
| LI-02, LI-03 | D1 e D2 trabalham juntos; nenhum vê ou grava na ordem do outro |
| LI-04, LI-05 | Mesmo arquivo: o segundo recebe 409 com o nome de quem usa. Mesma tarefa: a Central recusa a ordem |
| LI-06, LI-07 | C4 e C5 valem também para o D2; no C5 a ordem é reaberta por ordem assinada |
| LI-08 | Os três modos da reserva |
| RE-01 a RE-09 | Nascer desligado e cada caminho de `RECUPERACAO.md` |

## Rodar
```
git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'    # só em clone raso
bash integracao-d2/laboratorio/rodar.sh        # 17 testes, cerca de 40 s
bash integracao-d2/laboratorio/mutacoes.sh     # 15 defeitos plantados, cerca de 1 min
node integracao-d2/laboratorio/prontidao.mjs   # só leitura
node --test integracao-d2/laboratorio/prontidao.test.mjs
```
Precisa de Node 22.15+ e PostgreSQL 16. Não usa rede nem o repositório `solutions-tests`.

## Resultados
| O quê | Resultado |
|---|---|
| Teste integrado (`rodar.sh`) | 17 de 17 |
| Defeitos plantados na junção (`mutacoes.sh`) | 15 de 15 pegos |
| Conferidor de prontidão | 8 de 8; neste ramo: coerente, 2 passos por fazer |
| Reserva, suíte original | 34 de 34; defeitos plantados: 40 de 40 pegos |
| Ponte, suíte original, com a identidade do D1 e com a do D2 | 30 de 30 e 30 de 30 |
| Guarda de arquivos e tela de credencial (Chromium), originais | ok |

Saídas em `evidencias/`.

## O que NÃO foi provado
1. **Nada foi conferido no HML.** O laboratório usa a cópia das 15 funções que o D2 leu em 27/12 à tarde. Por isso `sql/conferir.sql` tem de ser refeito na hora de instalar.
2. **Ciclo da Joana Nativa ("Encaminhe ao D2:" → D3 → correção) não rodou aqui.** Os 25 testes `D2-01` a `D2-25`, a regressão do D1 e o isolamento do D4 precisam do `solutions-tests`, fora do ambiente desta rotina. Os resultados que existem são os do D2, em `../evidencias/`. O SQL e a função não mudaram desde então.
3. **A função `pts-hml` do teste é a 916b55f**, a mesma da bancada do D1; a que está no ar pode ser mais nova.
4. **Simulados:** GitHub (repositório local), o disparo da rotina (a ordem é marcada `acionada`), passkey e chaves. Duas funções do banco citam tabelas da missão, que a bancada não tem; são instaladas e comparadas, não executadas nesse trecho.
5. **A rotina do D2 não existe ainda.** A prova real é o passo 14 de `PRONTIDAO.md`.

## Para o D3
- Conferir que só esta pasta é nova: comparar este ramo com ec71f3f e 12c488c.
- `paralelo.mjs` neste ramo responde código 3, e é esperado: aponta o workflow (arquivo reservado, que as duas entregas mudam) e as três versões anteriores da própria reserva (qsrux0g1, m5rtnh1x e 5g49b4lq), que este ramo substitui.
- Achado sobre desligar e religar o D2 com ordem aberta: `RECUPERACAO.md`, caso 2.
