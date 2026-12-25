# Joana nativa v1.8.3-r3 — do pedido do titular à tarefa e à ordem, na mesma conversa (D1, 25/12/2026)

TSK-20261225-WR6XAD · ORD-20261225-6D2A7B4S · base v1.8.2-r2 `f96bfe2`, sem alteração nela.
**LABORATÓRIO.** Nada aplicado, implantado, ligado ou gasto. O HML não foi lido nem tocado nesta ordem.

**Revisão r3 (TSK-20261225-WR6XAD):** corrige N-1, N-2, N-3 e N-5 do parecer D3 ORD-20261225-X3G8XTTZ sobre `da21c1a`. A correção mínima do D3 (`solutions-tests` @`8371cf83`, `x3g8xttz/correcao-minima.patch`) entra **sem alteração**. Por cima dela, a r3 cobre famílias de frases equivalentes. O delta para auditar é `git diff da21c1a -- protocolo/joana-integral/v183`.

## r3: o que mudou por impedimento
| Impedimento | Correção | Prova |
|---|---|---|
| **N-1** conversa retomava ordem | Correção do D3 (toda frase tem de ser retomada, ou ter até 2 palavras) **mais** `RE_CONVERSA`: se alguma frase pede explicação, mostra, resumo ou opinião, ou é pergunta, nada é retomado. Achado novo: "Continue. Explique melhor." passava também com a correção do D3. "explique" não tem "c"; os radicais agora são `explic`/`expliq` | N1-01, N1-02, RF-01 |
| **N-2** cancelamento ou acionamento afirmado sem existir | Correção do D3 **mais**: afirmação por particípio sem verbo auxiliar ("Pedido encaminhado ao D1.", "Ordem emitida.", "Já está com o D1.", "Sim, cancelado."); "o cancelamento foi feito" e "fiz o cancelamento"; e a ressalva "Não se preocupe" / "Não tem problema" deixou de contar como negação. Antes, "Não se preocupe: a ordem foi emitida." passava, mesmo com a correção do D3 | N2-01..N2-04, RF-03, RF-04 |
| **N-3** fato verdadeiro da Central apagado | Correção do D3 (código lido do banco sustenta a frase) **mais** `estadosLidos()`: o estado de cada TSK/ORD vem do que o banco devolveu nesta resposta (estado operacional, painel, ferramentas, encaminhamentos). Se o estado lido confirma, a frase fica. Se desmente, sai | N3-01..N3-03, RF-05 |
| **N-5** negativa em linguagem natural | Correção do D3 (`RE_NEGA_D1`) **mais** `RE_NEGA_R3`, que cobre a família, com ou sem vírgula/ponto: "não passe/mande/envie/abra…", "ainda não", "por enquanto não", "não é para…", "não quero que…", "sem encaminhar", "segure/aguarde/deixa em espera", "só registre", "deixe para amanhã". Pedidos afirmativos e negações que fazem parte da especificação ("alerta que não dispare e-mail repetido") continuam ação | N5-01, N5-02, RF-02 |

**Leves:** N-4 entra pela linha SQL da correção do D3 (`y.seq < ev.seq`); RF-07 e RF-08 aprovados. N-6 e N-7 não foram tratados.

**Contraprovas:** `testes/contraprovas-r3.sh` (só Node, 9 casos). Cada trava nova retirada faz o seu teste falhar. Em `contraprovas.sh`, m2 e m3 passaram a retirar junto as travas do D3 e da r3, porque elas cobrem as mesmas frases (redundância esperada). m4 foi ajustado à assinatura nova. Resultado: 26/26.

**Resultados (`saidas/r3-*.txt`):** unidade 50/50 (r3 11, mais as 39 anteriores); laboratório PG16 48/48; contraprovas 26/26 + 9/9; sondas do D3 RF-01..RF-12 12/12 sobre a r3. Nas sondas, as frases que ainda passavam com a correção mínima agora saem: "Não se preocupe: a ordem foi emitida.", "Sim, o cancelamento foi feito." e "Sim, já está com o D1.".

**Revisão r2 (ORD-20261225-V4HTV0Q6):** corrige A-1 e M-1..M-5 do parecer D3 ORD-20261225-HQGF2V5U sobre `431f9be`. O delta é `git diff 431f9be -- protocolo/joana-integral/v183`. O texto abaixo já descreve a r2.

## r2: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **A-1** fato verdadeiro apagado | Desligado e sem ação pedida, o caminho é o da v1.8.2-r2, sem trava. Ligado, a frase é comparada com o que foi lido (Central, painel, busca, ferramentas, avisos na conversa): fato sustentado fica; ação afirmada sem prova sai | CR-01..03, IN-12 |
| **M-1** desistência não cancelava emissão interrompida | `desistir` cancela também `emitindo`. Emissão e disparo passam por `emitir_ordem` e `acionar_ordem`, que travam a mesma linha e chamam as funções do D4 por dentro: depois da desistência, nada sai | CR-04..06 |
| **M-2** "continue a explicação" retomava | A frase inteira tem de falar da execução. "Prossiga com o filtro" só vale se houver esse pedido parado | CR-07, IN-11 |
| **M-3** negação e infinitivo | A negação vale em qualquer oração. Infinitivo solto e pergunta são consulta; "Você pode criar…?" continua ação | CR-08, IN-09, IN-10 |
| **M-4** dizia "cancelada" com a ordem ativa | `desistir` devolve o que cancelou, o que segue ativo e o que já acabou, com o estado lido na Central. O servidor escreve isso, e a frase do modelo que contradiz sai | CR-09..11, IN-13 |
| **M-5** emitida sem disparo ficava órfã | Pendente e nunca acionada: `retomaveis` aponta e "prossiga" aciona a **mesma** ordem uma vez, pela `acionar_retomada` do D4. Nos outros casos, nada é acionado e o motivo e a retomada vêm do estado real | CR-12..15 |

**Escolha para conferir (M-4):** a nativa **não cancela** ordem já emitida. Ela informa que a ordem segue ativa e que o cancelamento é uma ordem assinada, pelo painel ou pela Joana do ChatGPT. Assinar `cancelar` caberia na delegação da Joana, mas seria um poder novo desta função; fica para o Renato e o D3.

**Leves L-1 a L-3:** não tratados. O texto deles está só no parecer, em repositório fora do ambiente desta rotina.

## O que muda
O titular escreve "desenvolva X" para a Joana nativa. O pedido vira **uma** tarefa (TSK) ligada ao protocolo e, se a Central puder acionar o D1, **uma** ordem (ORD) assinada. As fases, a entrega e o parecer voltam à mesma conversa pelo vínculo que o canal do D4 já usa.

| Peça | Papel |
|---|---|
| `funcao/intencao.mjs` | Separa ação de consulta sem modelo. Na dúvida, é consulta. Também aponta frase que afirma ou promete ação sem prova. |
| `funcao/encaminhar.mjs` | Orquestra: lê a situação, registra, emite, reconcilia. Escreve a linha "Registro: …" no fim da resposta (o servidor escreve, não o modelo). |
| `funcao/emissor.mjs` | Mesma sequência do `ordem_emitir` do MCP v22: assina ORD/1, confere pela custódia, passa pela trava do D4 e aciona. Na r2, só fala com a Central pela porta da intenção. |
| `joana_integral_v1_8_3_encaminhar.sql` | 2 tabelas, 1 porta `public.joana_encaminhar` (só `service_role`) e 3 configurações. Nasce desligado. |
| `funcao/nucleo.mjs`, `atender.mjs`, `index.ts` | Cópias da r2 com os encaixes. Sem o encaminhador, o pedido ao modelo é igual ao da r2 (IN-08). `imagens.mjs` é idêntico. |

## Regras
- **Dois portões.** O classificador só *oferece* a ferramenta; o modelo decide chamar; o banco confere titular, acesso, projeto, janela e escopo. Consulta nem recebe a ferramenta.
- **Uma intenção = uma TSK = uma ORD.** Chave única `(protocolo, seq, finalidade)`. Tarefa, vínculo e intenção entram na mesma transação. O `ordem_id` é gravado antes da emissão e nunca muda; resposta perdida é conferida na Central.
- **Estado verdadeiro.** "Acionado" só com disparo aceito. Sem confirmação, a resposta diz "NÃO confirmado".
- **O modelo só escreve título e objetivo.** Executor (D1), revisor, tipo, classe, projeto, limites e login são fixos no banco. Nenhum segredo vai ao modelo. O texto original entra na ordem como dado, já limpo por `_joana_limpar`.
- **Impedida por janela, escopo, saldo, orçamento, bloqueio, ocupação ou intervalo:** a TSK fica criada (é ela que o Renato põe no escopo da janela), nenhuma ordem é emitida e a resposta traz o motivo e quando retoma.
- **Retomada.** `retomaveis` é o sinal, só leitura. A ordem sai quando o titular diz "prossiga" ou quando alguém chama `retomar()`. **Nada agenda isso aqui.** Vale por 72 h; "deixa pra lá" cancela o que ainda não tem ordem.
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
| `saidas/laboratorio.txt` | EN-01..21, SQ-01..04, DG-01..02 e CR-01..15 (r2), com Central, PTS, canal do D4 e Joana v1→v1.5 reais em PG16 descartável |
| `saidas/antes.txt` | os testes CR contra o código de `431f9be`: os achados se reproduzem |
| `saidas/intencao-e-regressao.txt` | IN-01..13, suíte da r2 e suíte da v1.8.1 contra o núcleo novo |
| `saidas/contraprovas.txt` | 26 proteções retiradas (14 da r2), uma a uma: o teste de cada uma falha |

Simulados: modelo, `/fire`, painel e busca de memória. Titular, logins, chaves e passkey são fictícios.

Reproduzir: `bash protocolo/joana-integral/v183/testes/rodar.sh` · `node --test protocolo/joana-integral/v183/testes/{intencao,regressao-v182,regressao-v18}.test.mjs` · `bash protocolo/joana-integral/v183/testes/contraprovas.sh`

## Roteiro HML (só depois do parecer do D3 e com autorização do Renato)
1. **Conferir antes:** SHA256SUMS; `joana_integral_estado` (r2) e `joana_operacional` presentes; `login_mcp` preenchido com o login de papel `joana`.
2. **Banco:** aplicar `joana_integral_v1_8_3_encaminhar.sql`. Ele PARA se faltar base. Nada liga.
3. **Função `joana-integral-tst`:** a entrada passa a importar `protocolo/joana-integral/v183/funcao/index.ts` fixada no commit auditado. Com a chave desligada, repetir a pergunta de aceite da r2.
4. **Ligar:** `update joana_memoria.config set valor = 'true', por = 'renato', em = clock_timestamp() where chave = 'encaminhar';`
5. **Aceite sem janela:** pedir um desenvolvimento pequeno. Esperado: 1 TSK, nenhuma ORD, motivo `sem_janela`. Repetir com uma pergunta: nada criado.
6. **Aceite com ordem real:** o Renato assina uma janela com essa TSK no escopo e escreve "prossiga". Esperado: 1 ORD, D1 acionado, fases e entrega na conversa.

7. **Aceite da r2, com o encaminhador ligado:** (a) com o D1 trabalhando, perguntar o que ele faz: a resposta sai inteira; (b) "Continue a explicação" com pedido parado: nenhuma ORD; (c) "Desenvolva X, mas não encaminhe ainda": nenhuma TSK; (d) "Cancele esse pedido" com ordem em execução: a resposta diz que ela segue ativa e a Central não muda.

## Reversão
1. Na hora: `update joana_memoria.config set valor = 'false' where chave = 'encaminhar';`
2. Função: voltar a entrada para `f96bfe2` (`v182/funcao/index.ts`).
3. Banco: `joana_integral_v1_8_3_encaminhar_volta.sql`. Sem uso, o banco volta idêntico (SQ-01). Com uso, a trilha e as tarefas ficam. Nesse caso, reinstalar por cima é recusado até alguém decidir o destino da trilha.

## Para o D3 e o Renato decidirem
1. **Chave de assinatura.** O emissor lê `JOANA_ORD_CHAVE` do ambiente. No Supabase os segredos são do projeto, então a função nativa já a alcançaria sem credencial nova. **Conferir no HML e aceitar** que mais uma função assine como Joana. Sem a chave, a TSK é criada e a resposta diz por que não há ordem.
2. **Origem na Central.** A tabela só aceita `painel`, `joana_mcp` e `agente`. Para não mudar guarda, a ordem nativa sai como `joana_mcp`; a origem real fica no texto da ordem e em `joana_memoria.intencoes`. A marca `rotina` impede a exceção humana de ordens conhecidas (G-5).
3. **Retomada automática.** O sinal existe; ligar uma agenda que chame `retomar()` é outra decisão.

## Limites
- "Continue" sozinho ainda retoma o pedido parado. Pedido no infinitivo solto ("Criar um filtro…") cai como consulta, de propósito.
- A trava compara palavras, não sentido: num pedido de ação, frase vaga sobre o D1 ("o D1 já está trabalhando") sai, mesmo se ele estiver em outra ordem.
- Disparo tentado e sem aceite fica com o ciclo da Central; a nativa não dispara em dobro.
- O classificador é uma lista de verbos em português. Pedido escrito de forma incomum cai como consulta e nada é encaminhado.
- `_joana_limpar` pode tirar palavras legítimas do título ou do objetivo ("chave", "token", endereços).
- O rascunho que aparece enquanto o modelo escreve ainda não passou pela trava de promessas; a resposta final, sim.
- Com a função nova no ar e a chave desligada, nada é encaminhado, mas a trava de promessas já vale para toda resposta.
- Só o projeto `teste` nasce liberado, com até 6 encaminhamentos em 24 h. Demanda visual não é encaminhada por aqui.
- `index.ts` teve só a sintaxe conferida: o Deno não está disponível neste ambiente. O modelo real não foi usado.
