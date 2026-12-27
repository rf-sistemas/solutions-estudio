# D2 → Solutions Estúdio: integração em laboratório

ORD-20261227-KUZUV7M8 · TSK-20261227-YHT2MK · missão MIS-20261227-BC37FA, etapa 1 de 1 (pedido DEM-20261227-570XDP4Y).
**Só laboratório: nada mesclado, publicado, instalado ou ligado.**

## O que é esta entrega
Um ramo só, a partir do `main` 19a62e4, com o que já existia em dois ramos separados e a prova de que funciona junto.

| Parte | De onde veio | Mudou aqui? |
|---|---|---|
| Pacote do D2 (identidade, SQL, credencial, rotina) | `claude/d2-integracao-estudio`, ec71f3f | não |
| Reserva de recursos na ponte, com C1 a C5 | `entrega/ord-20261227-nj695l52`, 12c488c | não |
| Teste integrado, prontidão e recuperação (`integracao-d2/laboratorio/`) | `entrega/ord-20261227-0066yp86`, 616efc3, da ordem cancelada antes de concluir | só os textos |
| Conferidor da entrega (`conferir-entrega.mjs`) e seus testes | novo, desta ordem | — |

A ordem anterior (ORD-20261227-0066YP86) foi cancelada com o trabalho já no GitHub. Este ramo continua aqueles commits, sem refazer nada; todas as suítes foram rodadas de novo aqui.

Os dois foram reaplicados sem conflito (`cherry-pick -x`, 7 commits). Fora desta pasta, nenhuma linha foi escrita nesta ordem nem na anterior.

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
node integracao-d2/laboratorio/conferir-entrega.mjs           # C4/C5 intactos e nada ligado
node --test integracao-d2/laboratorio/conferir-entrega.test.mjs
```
Precisa de Node 22.15+ e PostgreSQL 16. Não usa rede nem o repositório `solutions-tests`.

## Resultados
| O quê | Resultado |
|---|---|
| Teste integrado (`rodar.sh`) | 17 de 17 |
| Defeitos plantados na junção (`mutacoes.sh`) | 15 de 15 pegos |
| Conferidor da entrega | 6 de 6 itens; 18 de 18 testes, 9 deles com defeito plantado no git |
| Conferidor de prontidão | 8 de 8; neste ramo: coerente, 2 passos por fazer |
| Reserva, suíte original | 34 de 34; defeitos plantados: 40 de 40 pegos |
| Ponte, suíte original, com a identidade do D1 e com a do D2 | 30 de 30 e 30 de 30 |
| Guarda de arquivos e tela de credencial (Chromium), originais | ok |

Saídas em `evidencias/`.

## C4 e C5 não regrediram
- **Mesmo código:** todos os arquivos de 12c488c estão aqui byte a byte, menos os dois que as duas entregas mudam (`executar.mjs` e o workflow). Nesses, a única diferença são as linhas do D2. `conferir-entrega.mjs` confere e acusa qualquer mudança.
- **Mesmos testes:** a suíte original passa, C4 em RP-20 a RP-23 e C5 em RP-24 a RP-28. Os 15 defeitos plantados de C4 e C5 são pegos.
- **Também com o D2 e a Central real:** LI-06 (C4) e LI-07 (C5).
- A C4 entregue em `dbbcfda` é a mesma mudança do commit 4e6fd45, que está dentro de 12c488c.

## Nada implantado
Reserva em `desligado`, sem `d2-rotina.json`, rotina do D1 igual à do `main` e SQL do D2 que nasce desligado: tudo no item "nada ligado" do conferidor. O ramo não foi mesclado, e nenhum SQL, função, página ou segredo foi tocado.

## O que NÃO foi provado
1. **Nada foi conferido no HML.** O laboratório usa a cópia das 15 funções que o D2 leu em 27/12 à tarde. Por isso `sql/conferir.sql` tem de ser refeito na hora de instalar.
2. **Ciclo da Joana Nativa ("Encaminhe ao D2:" → D3 → correção) não rodou aqui.** Os 25 testes `D2-01` a `D2-25`, a regressão do D1 e o isolamento do D4 precisam do `solutions-tests`, fora do ambiente desta rotina. Os resultados que existem são os do D2, em `../evidencias/`. O SQL e a função não mudaram desde então.
3. **A função `pts-hml` do teste é a 916b55f**, a mesma da bancada do D1; a que está no ar pode ser mais nova.
4. **Simulados:** GitHub (repositório local), o disparo da rotina (a ordem é marcada `acionada`), passkey e chaves. Duas funções do banco citam tabelas da missão, que a bancada não tem; são instaladas e comparadas, não executadas nesse trecho.
5. **A rotina do D2 não existe ainda.** A prova real é o passo 14 de `PRONTIDAO.md`.

## Para o D3: o parecer
A conclusão da auditoria **começa** por uma destas duas linhas, inteira, com um espaço entre os campos:
```
PARECER: APROVADO ordem=<ordem de auditoria> commit=<40> parecer=<dono/repo>@<40>/<caminho> sha256=<64>
PARECER: CORRIGIR ordem=<ordem de auditoria> commit=<40> parecer=<dono/repo>@<40>/<caminho> sha256=<64>
```
- `ordem=` é a ordem de auditoria **do D3**, não a KUZUV7M8. `commit=` é o da linha `ENTREGA:` da conclusão desta ordem.
- As referências ao pedido (DEM-20261227-570XDP4Y) e à execução (ORD-20261227-KUZUV7M8) vão no texto, abaixo da linha.
- `PARECER:` aparece uma vez só no texto. Só o veredito, sem os campos, não é lido pelo Estúdio como aprovação nem como correção.
- Para conferir antes de enviar: `node integracao-d2/laboratorio/conferir-entrega.mjs parecer <arquivo> <ordem de auditoria> <commit>`.

## Para o D3: onde olhar
- Novo nesta ordem: comparar com 616efc3. Novo em relação às duas entregas: só esta pasta.
- `node integracao-d2/paralelo/paralelo.mjs . HEAD` responde código 3, e é esperado: aponta o workflow (arquivo reservado, que as duas entregas mudam) e ramos anteriores do mesmo trabalho, que este substitui.
- Achado sobre desligar e religar o D2 com ordem aberta: `RECUPERACAO.md`, caso 2.
