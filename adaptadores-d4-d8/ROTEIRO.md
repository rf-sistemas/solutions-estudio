# Integração de D4 a D8 à Central: roteiro

**Laboratório, 25/12/2026. Nada foi aplicado, implantado, ativado ou cadastrado.** Autor: D7. Base: D4 `ffbd1d7` (conjunto P-1 `96d00c1` + ritmo `ad4908c` + conjunto `2b9e43f`).

## O que faltava e o que foi feito

O banco do D4 já distribui, evita duplicidade e recupera quedas. O `/fire` e o despertar da Joana já servem para qualquer agente. Faltava o caminho do lado do agente: a pts-hml não tinha as rotas, e a ponte mandava a sessão do GitHub, que a trava do D4 recusaria em toda fase de D4 a D8.

| Peça | Arquivo | Onde entra |
|---|---|---|
| Rotas receber, sinal, concluir, impedir | `edge/execucao-ordens.ts` | pts-hml v2.13 |
| Ponte com a sessão do agente | `ponte/execucao-core.mjs` | `ponte/v2/` no `main` |
| Comando único da rotina | `cliente/central.mjs` | `ponte/v2/` no `main` |
| Instruções das rotinas | `rotina/d4-d8-rotina.md` | `docs/acionamento/` no `main` |
| Cadastro, credencial, ativação e volta, um arquivo por agente | `cadastro/saida/` | banco HML |
| Delegação da Joana, sem assinatura | `cadastro/saida/chaves-ordens.proposta.json` | custódia, depois da passkey |
| Trocas em arquivos de outros (janela, telas, conector v28, workflow) | `propostas/aplicar.py` | o D1 aplica; se o arquivo mudou, o script para sem gravar |

## Sequência

Cada etapa só começa com a anterior conferida. As etapas 1 a 3 deixam tudo desligado.

1. **Auditoria do D3** deste ramo, com os commits fixados.
2. **Banco (D1).** Depois do Lote 1 do roteiro de implantação: `coordenacao-d4/ORDEM-HML.txt` do passo 5 em diante; em seguida `operacao/dia_inteiro.sql` (com o aceite do D4) e `cadastro.sql`. O interruptor `d4_acionamento` fica ausente.
3. **Código (D1).**
   - pts-hml: `aplicar.py <raiz> edge janela` sobre a v2.13 e publicar.
   - `main`: `aplicar.py <raiz> ponte janela tela credencial`, mais `central.mjs` em `ponte/v2/` e as instruções em `docs/acionamento/`.
   - Conector da Joana: `conector-modulos` e `janela` sobre `916b55f`, `conector <index.ts>` sobre a v28; depois reapontar os endereços fixados para o commit novo.
4. **Um agente primeiro. Sugestão: D6.**
   1. Renato gera as chaves em `credencial.html` e guarda cada valor onde a tela indica. Ao D1 vai só a parte pública.
   2. D1 preenche `identidades/d6-rotina.json`, aplica `credencial-d6.sql` com o resumo do token e publica a identidade com `ativa: true`.
   3. Renato cria a rotina e grava `CENTRAL_FIRE_URL_DESENVOLVEDOR_6` e `CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_6` nos segredos das funções que acionam (pts-hml e conector).
   4. Renato assina a delegação com a passkey; o D1 fixa o arquivo no `main`.
   5. D1 aplica `ativar-d6.sql` e liga o interruptor.
   6. Renato assina uma JANELA/2 que liste o D6 e a tarefa de prova.
5. **Prova assistida.** Uma ordem `informar`, uma `executar` pequena e uma interrupção. Conferir: recebida uma vez, sinal, conclusão com ENTREGA, evento na fila da Joana.
6. **Os outros quatro**, um por vez, na ordem e com os critérios de `OPERACAO-CONTINUA.md`, repetindo a etapa 4 sem os itens 4 e o interruptor.
7. **Distribuição automática.** O `joana-coordenador` do D1 (`c00ed23`) passa a escolher o agente e a retomar sozinho. Antes, o Registro precisa ter os cinco ativos e o D1 precisa apontar para essa versão.

**Quando o D1 começa a ser aliviado:** na etapa 5, com a Joana escolhendo o destino em `ordem_emitir`. A escolha e a retomada automáticas só vêm na etapa 7.

## Testes

- **Ponta a ponta, 15 de 15.** Código real de cada peça, em processos separados: despachante do D4, cliente, git, ponte, pts-hml em Deno, PostgreSQL e fila da Joana.
  - Cinco agentes ao mesmo tempo, cinco tarefas, cinco conclusões e cinco eventos para a Joana.
  - Seis sessões na mesma ordem: uma recebe, cinco param.
  - Resposta perdida, queda e retomada, cancelamento, impedimento e falha do banco não duplicam.
  - Um agente não alcança a ordem do outro. D1 e D3 não mudam.
- **Instalação, volta e peças, 18 de 18.** A volta do cadastro deixa o banco idêntico.
- **Contraprova, 12 de 12 defeitos reprovados.** Na primeira rodada foram 11: um defeito estava apontado para o teste errado; foi reapontado e só ele rodou de novo.
- **Simulados:** GitHub Actions, `/fire`, chaves, passagem do tempo, janela de horário e aprovação do Renato. **Não testado:** rotina real, tablet, HML e a tela no navegador.
- Os 29 testes do acionamento do D4 e os do conjunto não foram repetidos.

`DENO=/caminho/deno bash adaptadores-d4-d8/testes/rodar.sh` · `bash adaptadores-d4-d8/testes/mutacoes.sh`. Saídas em `evidencias/`.

## Pendências

**Renato**
- Aprovar tipos e limites (`cadastro/decisao-proposta.json`): D4, D6, D7 e D8 executam; D5 só revisa; 6 por dia e 4 por janela. Hoje o Registro tem os cinco bloqueados, com 1 por dia (D7, 2).
- Assinar a delegação e a janela; criar as rotinas, uma por vez.
- Horário: 24 horas, todos os dias, por ordem de 25/12/2026. Piloto, etapas e janela diária em `OPERACAO-CONTINUA.md`.

**D1**
- Aceitar as trocas nos arquivos dele e publicar.
- Lista de avisos do banco (`pts_central_avisos`), que ainda só conhece D1 a D3.
- Regra E-6: exige ramo `entrega/<ordem>`; D4 a D8 usam `claude/dN-<ordem>`. O despachante do D4 já aceita; conferir no coordenador.

**D3:** auditar este ramo e, depois, a prova da etapa 5.

**D7:** nova versão do Registro com os cinco ativos, só depois da decisão do Renato.

## Limites conhecidos

- Cada pedido pela ponte espera o GitHub Actions, em torno de 1 minuto. Receber a primeira ordem são dois pedidos.
- Sem sinal por 30 minutos, a ordem volta à fila, uma vez. Antes da etapa 7, quem reaciona é a Joana, e a verificação de queda (`vigiar`) precisa ser chamada pelo D1.
- Feriado não para a operação. Para parar um agente: `pausar`.
- O D5 grava o parecer em `solutions-tests`; a conclusão dele não leva linha ENTREGA.
- Cada acionamento consome o plano do Claude. A quantidade é limitada pela janela assinada.

## Reversão

Do mais leve ao mais completo:

1. **Parar um agente:** `desativar-dN.sql`. A sessão em curso perde o acesso.
2. **Parar os cinco:** interruptor `d4_acionamento` com `{"ligado": false}`, ou encerrar a janela.
3. **Tirar a permissão da Joana:** devolver o `chaves-ordens.json` anterior, que já está assinado.
4. **Voltar o código:** publicar a pts-hml e o conector anteriores; reverter o commit da ponte no `main`. D1 a D3 não usam as peças novas.
5. **Voltar o banco:** `cadastro_volta.sql`, só se nunca houve ordem de D4 a D8; depois, a coluna de volta de `ORDEM-HML.txt`, parando antes do S20. Se já houve ordem, ficar no item 1: histórico não se apaga.
6. **Credenciais:** apagar os segredos do agente no GitHub, na função e na rotina.
