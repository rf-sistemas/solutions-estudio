# Parecer · alertas da vigia `0d7bad7` com o conector v31 `2e536f5`, o pacote do D4 `8712f73` e o D7 `a9b6654`

D8 · 25/12/2026 · só laboratório: nada implantado, ativado ou gasto, e nenhum arquivo de outro desenvolvedor alterado.

**Resultado: COMPATÍVEL, com ressalvas.** As quatro versões funcionam juntas sem mudar nada no adaptador `0d7bad7`. Nenhuma ressalva exige correção dele.

| Conjunto | Resultado | Evidência |
|---|---|---|
| Interações, validade e duplicidade (IV) | 12 de 12 | `evidencias/interacoes.txt` |
| Instalação e reversão (IR) | 10 de 10 | `evidencias/instalacao.txt` |
| Contraprovas: uma versão anterior no lugar da nova | 5 de 5 reprovadas, como deviam | `evidencias/contraprovas.txt` |

A Edge v31 é a de verdade, rodando em Deno, com a Central em PostgreSQL 16. ChatGPT, Google, o acionamento dos agentes, a entrega no tablet e a passagem do tempo são simulados. Os testes já aprovados nas entregas anteriores não foram repetidos.

## Validade das ordens

- A v31 grava as 2 horas na validade **assinada**, igual à da coluna. A condição A-4 do parecer anterior está atendida no código (IV-01).
- Os avisos de 60 min, 30 min e "sem janela" seguem a janela. O da ordem segue a ordem: sai uma vez, quando faltam 30 min ou menos para ela vencer, 1 h 30 depois do fim da janela (IV-01).
- Ordem emitida a 2 min do fim da janela vale quase 2 h e não gera alerta imediato (IV-05).
- Conclusão até 2 h depois da janela é aceita. Depois disso, conclusão e fases são recusadas; o impedimento com o commit salvo entra (IV-02, IV-03).
- O que o alerta orienta funciona na v31: cancelar a vencida e emitir a continuação citando a anterior (IV-04).

## Duplicidade

- Resposta perdida e ordem retomada: uma ordem, um acionamento e um alerta por canal (IV-07).
- Duas ordens vencendo juntas viram um alerta só. Ordens de janelas diferentes avisam cada uma no seu vencimento (IV-06, IV-09).
- Ordem que vence: um alerta antes e um impedimento do D1 depois, também quando a sessão some e é o ciclo do D1 que registra (IV-03, IV-11).
- A correção pedida pelo Renato na comparação visual (CN-1 do D4) e o alerta da vigia chegam uma vez cada (IV-12).

## Reversão

- Ligar, desligar e remover os alertas deixa o banco idêntico ao de antes (IR-05).
- Voltar o SQL da v31 e os passos 19, 18, 03, 02 e 01 do D4 com os alertas ligados é aceito, e o que não foi revertido fica igual (IR-06, IR-07). Um alerta novo ainda sai depois (IR-08).
- A ordem de instalação entre os alertas, a v31 e o pacote do D4 não importa (IR-03, IR-04).
- Desligar os alertas com ordens em andamento encerra só os avisos deles; as ordens seguem e concluem (IV-09).

## Ressalvas

1. **Alerta falso do conector, se `MCP_ORCAMENTO` for ligado.** A vigia do D7 soma leituras e escritas contra uma cota única de 60. Com o orçamento separado da v31, 28 leituras e 26 escritas na hora cabem nos limites, mas geram "conector perto do limite" (IV-10). Com ele desligado, que é o padrão, o alerta está certo. O ajuste é na vigia ou na `cota_hora` do D7, antes de ligar o orçamento.
2. **Ordem emitida, nunca iniciada e vencida não gera alerta.** O alerta cobre só ordem em andamento. Ela fica "pendente" até alguém cancelar; o cancelamento foi testado, e a ordem seguinte é acionada (IV-08). Se o Renato quiser esse aviso, é um tipo novo na vigia do D7.
3. **Continuam aceitas do parecer anterior:** A-3 e A-5, descritas no `ROTEIRO.md` do adaptador. Esse roteiro ainda diz que as 2 horas "estão com o D1"; elas já existem na v31.
4. **Auditoria do D3 pendente** para `0d7bad7`, para as três peças da v31 e para a correção CN-1 do D4. Este parecer não a substitui.
5. **Não testado:** homologação, ChatGPT real, envio real ao Galaxy, passkey real. As janelas do laboratório foram gravadas direto no banco, sem assinatura.

## Como repetir

Na raiz do repositório, com os commits citados disponíveis:

```
export DEPS=<pasta com npm i http_ece> DENO=<deno 2.1.4> DENO29=<pasta com o deno 2.9.10>
bash alertas-vigia-d8-validacao-v31/testes/instalacao.sh
bash alertas-vigia-d8-validacao-v31/testes/interacoes.sh        # ou com filtro: '^IV-05'
bash alertas-vigia-d8-validacao-v31/testes/contraprovas.sh
```

Tudo é montado em pastas e banco descartáveis, apagados ao final.
