# Joana nativa v1.8.3 — do pedido do titular à tarefa e à ordem, na mesma conversa (D1, 25/12/2026)

TSK-20261225-WR6XAD · ORD-20261225-6D2A7B4S · base v1.8.2-r2 `f96bfe2`, sem alteração nela.
**LABORATÓRIO.** Nada aplicado, implantado, ligado ou gasto. O HML não foi lido nem tocado nesta ordem.

## O que muda
O titular escreve "desenvolva X" para a Joana nativa. O pedido vira **uma** tarefa (TSK) ligada ao protocolo e, se a Central puder acionar o D1, **uma** ordem (ORD) assinada. As fases, a entrega e o parecer voltam à mesma conversa pelo vínculo que o canal do D4 já usa.

| Peça | Papel |
|---|---|
| `funcao/intencao.mjs` | Separa ação de consulta sem modelo. Na dúvida, é consulta. Também aponta frase que afirma ou promete ação sem prova. |
| `funcao/encaminhar.mjs` | Orquestra: lê a situação, registra, emite, reconcilia. Escreve a linha "Registro: …" no fim da resposta (o servidor escreve, não o modelo). |
| `funcao/emissor.mjs` | Mesma sequência do `ordem_emitir` do MCP v22: assina ORD/1, confere pela custódia, passa pela trava do D4 e aciona. |
| `joana_integral_v1_8_3_encaminhar.sql` | 2 tabelas, 1 porta `public.joana_encaminhar` (só `service_role`) e 3 configurações. Nasce desligado. |
| `funcao/nucleo.mjs`, `atender.mjs`, `index.ts` | Cópias da r2 com os encaixes. Sem o encaminhador, o pedido ao modelo é igual ao da r2 (IN-08). `imagens.mjs` é idêntico. |

## Regras
- **Dois portões.** O classificador só *oferece* a ferramenta; o modelo decide chamar; o banco confere titular, acesso, projeto, janela e escopo. Consulta nem recebe a ferramenta.
- **Uma intenção = uma TSK = uma ORD.** Chave única `(protocolo, seq, finalidade)`. Tarefa, vínculo e intenção entram na mesma transação. O `ordem_id` é gravado antes da emissão e nunca muda; resposta perdida é conferida na Central.
- **Estado verdadeiro.** "Acionado" só com disparo aceito. Sem confirmação, a resposta diz "NÃO confirmado".
- **O modelo só escreve título e objetivo.** Executor (D1), revisor, tipo, classe, projeto, limites e login são fixos no banco. Nenhum segredo vai ao modelo. O texto original entra na ordem como dado, já limpo por `_joana_limpar`.
- **Impedida por janela, escopo, saldo, orçamento, bloqueio, ocupação ou intervalo:** a TSK fica criada (é ela que o Renato põe no escopo da janela), nenhuma ordem é emitida e a resposta traz o motivo e quando retoma.
- **Retomada.** `retomaveis` é o sinal, só leitura. A ordem sai quando o titular diz "prossiga" ou quando alguém chama `retomar()`. **Nada agenda isso aqui.** Vale por 72 h; "deixa pra lá" cancela.
- **Exclusivo do titular** (implantar, publicar, aprovar, abrir janela, liberar, gastar): nunca vira tarefa.

## Por que a automação antiga não desperta desde 21/12
Pelo código, **é o comportamento previsto da v1.1**, ativada nessa data. O `prova_eventos('emitir_estudio')` ganhou a condição `not joana_memoria._integral_cuida(...)`: com a nativa ligada no projeto, a mensagem que ela atende não gera evento para o ChatGPT. DG-01 reproduz com o SQL real: mensagem atendida pela nativa, 0 eventos; devolvida por ela, 1; com a nativa desligada, 1; nunca 2.

- **Não foi conferido no HML.** Outras causas possíveis: assinatura do evento vencida (`refresh_before`) ou cancelada. Conferir, só leitura:
  `select nome, cancelada_em, refresh_before, verificada_em from prova_eventos.assinaturas;`
  `select date_trunc('day', em), count(*) filter (where devolvida_em is null), count(devolvida_em) from joana_memoria.chamadas group by 1 order by 1;`
- **Decisão:** não religar o caminho antigo para as mesmas mensagens, porque seriam dois consumidores. A v1.8.3 usa o gatilho que já existe e não cria gatilho, agenda nem assinatura (DG-02).

## Provas
| Saída | Resultado |
|---|---|
| `saidas/laboratorio.txt` | EN-01..21, SQ-01..04 e DG-01..02, com Central, PTS, canal do D4 e Joana v1→v1.5 reais em PG16 descartável |
| `saidas/intencao-e-regressao.txt` | IN-01..08, suíte da r2 e suíte da v1.8.1 contra o núcleo novo |
| `saidas/contraprovas.txt` | 12 proteções retiradas, uma a uma: o teste de cada uma falha |

Simulados: modelo, `/fire`, painel e busca de memória. Titular, logins, chaves e passkey são fictícios.

Reproduzir: `bash protocolo/joana-integral/v183/testes/rodar.sh` · `node --test protocolo/joana-integral/v183/testes/{intencao,regressao-v182,regressao-v18}.test.mjs` · `bash protocolo/joana-integral/v183/testes/contraprovas.sh`

## Roteiro HML (só depois do parecer do D3 e com autorização do Renato)
1. **Conferir antes:** SHA256SUMS; `joana_integral_estado` (r2) e `joana_operacional` presentes; `login_mcp` preenchido com o login de papel `joana`.
2. **Banco:** aplicar `joana_integral_v1_8_3_encaminhar.sql`. Ele PARA se faltar base. Nada liga.
3. **Função `joana-integral-tst`:** a entrada passa a importar `protocolo/joana-integral/v183/funcao/index.ts` fixada no commit auditado. Com a chave desligada, repetir a pergunta de aceite da r2.
4. **Ligar:** `update joana_memoria.config set valor = 'true', por = 'renato', em = clock_timestamp() where chave = 'encaminhar';`
5. **Aceite sem janela:** pedir um desenvolvimento pequeno. Esperado: 1 TSK, nenhuma ORD, motivo `sem_janela`. Repetir com uma pergunta: nada criado.
6. **Aceite com ordem real:** o Renato assina uma janela com essa TSK no escopo e escreve "prossiga". Esperado: 1 ORD, D1 acionado, fases e entrega na conversa.

## Reversão
1. Na hora: `update joana_memoria.config set valor = 'false' where chave = 'encaminhar';`
2. Função: voltar a entrada para `f96bfe2` (`v182/funcao/index.ts`).
3. Banco: `joana_integral_v1_8_3_encaminhar_volta.sql`. Sem uso, o banco volta idêntico (SQ-01). Com uso, a trilha e as tarefas ficam. Nesse caso, reinstalar por cima é recusado até alguém decidir o destino da trilha.

## Para o D3 e o Renato decidirem
1. **Chave de assinatura.** O emissor lê `JOANA_ORD_CHAVE` do ambiente. No Supabase os segredos são do projeto, então a função nativa já a alcançaria sem credencial nova. **Conferir no HML e aceitar** que mais uma função assine como Joana. Sem a chave, a TSK é criada e a resposta diz por que não há ordem.
2. **Origem na Central.** A tabela só aceita `painel`, `joana_mcp` e `agente`. Para não mudar guarda, a ordem nativa sai como `joana_mcp`; a origem real fica no texto da ordem e em `joana_memoria.intencoes`. A marca `rotina` impede a exceção humana de ordens conhecidas (G-5).
3. **Retomada automática.** O sinal existe; ligar uma agenda que chame `retomar()` é outra decisão.

## Limites
- O classificador é uma lista de verbos em português. Pedido escrito de forma incomum cai como consulta e nada é encaminhado.
- `_joana_limpar` pode tirar palavras legítimas do título ou do objetivo ("chave", "token", endereços).
- O rascunho que aparece enquanto o modelo escreve ainda não passou pela trava de promessas; a resposta final, sim.
- Com a função nova no ar e a chave desligada, nada é encaminhado, mas a trava de promessas já vale para toda resposta.
- Só o projeto `teste` nasce liberado, com até 6 encaminhamentos em 24 h. Demanda visual não é encaminhada por aqui.
- `index.ts` teve só a sintaxe conferida: o Deno não está disponível neste ambiente. O modelo real não foi usado.
