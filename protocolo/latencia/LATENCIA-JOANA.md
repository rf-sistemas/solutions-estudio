# Meta do Renato: 10 a 15 s entre o envio e a resposta efetiva da Joana na tela (D1, 21/12/2026)

Confirmação de recebimento não conta como resposta. Tudo abaixo foi medido só com leitura do HML ou numa bancada local descartável.
Nenhum serviço foi contratado e nada foi implantado.

## 1. Quanto leva hoje (dados reais do HML, só leitura)

**Conversas reais, do envio à resposta da Joana gravada** (`estudio_joana.eventos`, 21/12):

| Envio (UTC) | Resposta | Tempo | Como a Joana soube |
|---|---|---|---|
| 03:00:02 | 03:00:43 | 42 s | o Renato avisou pelo ChatGPT |
| 03:01:18 | 03:02:03 | 45 s | o Renato avisou pelo ChatGPT |
| 03:29:34 | 03:30:56 | 81 s | o Renato avisou pelo ChatGPT |
| 03:58:24 | 04:00:07 | **104 s** | evento automático (v0.2) |
| 04:03:14 | 04:04:48 | **95 s** | evento automático (v0.2) |
| 17:24:06 | 17:26:22 | **136 s** | evento automático (v0.2) |

A isso ainda se soma a tela: o painel da Joana busca novidades a cada **20 s** (`paineis/estudio-joana.js`, `INTERVALO_MS = 20000`).

**Onde vai o tempo** (`prova_eventos.envios`, 10 entregas reais):

| Trecho | Medido | Observação |
|---|---|---|
| Mensagem → evento criado | 0 a 60 s | o evento sai pelo agendador de 1 em 1 min (todos os eventos nascem no segundo :00). Ex.: 17:24:06 → 17:25:00 = 54 s |
| Evento → aceito pela OpenAI | **0,5 a 3,0 s** | resposta HTTP 200 |
| Aceito → a Joana começa a processar | **17 a 365 s** (mediana ≈ 76 s) | é o ChatGPT acordando a conversa |
| Joana processa → resposta gravada | inclusa nos 80 s do exemplo das 17:25 | |
| Resposta gravada → tela | 0 a 20 s | sondagem de 20 s |

**Conclusão:** com a Joana rodando no ChatGPT, a meta não é atingível. O melhor caso medido para o ChatGPT só **começar** a processar já foi de 17 s. A documentação da OpenAI diz que o evento é processado de forma assíncrona e que só há entrega por webhook: não existe conexão persistente, streaming nem sondagem. Esse tempo não está sob nosso controle.

## 2. O que foi investigado

| Caminho | Resultado |
|---|---|
| Processamento imediato (gatilho no INSERT em vez do agendador de 1 min) | tira até 60 s. Custo zero. Sozinho não basta |
| Comunicação por eventos (MCP Events, o caminho atual) | entrega em 0,5–3 s, mas o ChatGPT acorda em 17–365 s. Não atende |
| Conexão persistente com o ChatGPT | não existe para servidores MCP: só webhook, sem streaming ou sondagem |
| Supabase Realtime (`postgres_changes`) na tela | tira até 20 s. Incluso no plano (cota gratuita de 2 milhões de mensagens/mês). Mediana publicada pela Supabase de dezenas de ms |
| Integração direta (o Estúdio chama o modelo pela API, com streaming) | **atende à meta** (seção 3). Exige chave de API paga, que é decisão do Renato |

## 3. Alternativa testada: resposta direta, com a tela atualizada na hora

**Arquitetura:**
1. O Renato envia a mensagem e ela entra na tabela.
2. Um gatilho chama na hora a função do Estúdio.
3. A função chama o modelo com streaming e grava a resposta enquanto ela chega.
4. O Supabase Realtime empurra cada trecho para a tela.

**Bancada (`bancada.mjs`, local e descartável):**
- Postgres 16, gatilho no INSERT, função em Node, empurrador por WebSocket no papel do Realtime e tela real no Chrome.
- O tempo é medido **na própria tela**, do clique ao texto aparecer no DOM.
- 15 repetições por perfil (`saida-bancada.json`):

| Perfil do modelo (premissa; o modelo não foi chamado) | 1º texto na tela (p50 / p95) | Resposta completa (p50 / p95) |
|---|---|---|
| Só a infraestrutura (modelo instantâneo) | 15 / 46 ms | 65 / 90 ms |
| Modelo rápido, sem raciocínio (1º trecho 0,8 s; 80 tok/s; 150 tokens) | 0,81 / 0,81 s | 2,7 / 2,7 s |
| Raciocínio curto (1º trecho 4 s; 60 tok/s) | 4,0 / 4,0 s | 6,5 / 6,5 s |
| Raciocínio longo (1º trecho 12 s; 50 tok/s; 200 tokens) | 12,0 / 12,0 s | **16,1 s (estoura)** |

**Leitura:**
- A infraestrutura gasta menos de 0,1 s. Na nuvem somam-se a rede e o início da função: a entrega real medida no HML foi de 0,5–3 s.
- O tempo total é praticamente o do modelo.
- Com modelo rápido ou raciocínio curto, a resposta completa fica em **≈ 3 a 9 s**, dentro da meta de 10–15 s.
- Raciocínio longo estoura a meta.

## 4. Custo estimado (preço de tabela, gpt-5-mini: US$ 0,25 por milhão de tokens de entrada e US$ 2,00 por milhão de saída)

| Uso | Tokens por mensagem (premissa) | Custo por mensagem | 50 mensagens/dia (≈ 1.500/mês) |
|---|---|---|---|
| gpt-5-mini | 4.000 de entrada (instruções + histórico) e 500 de saída | ≈ US$ 0,002 | ≈ **US$ 3/mês** (≈ R$ 17) |
| Modelo maior (5 a 10× o preço) | igual | ≈ US$ 0,01–0,02 | ≈ US$ 15–30/mês |

- Supabase Realtime e gatilho: dentro do plano atual, sem custo novo.
- O teste real que falta custaria **menos de US$ 0,10**: 30 mensagens, com chave limitada a US$ 5.

## 5. Ponto de decisão: quem é a "Joana rápida"

A Joana do ChatGPT tem a memória e o histórico do ChatGPT. A instância pela API não tem. Proposta híbrida:
- **Resposta imediata** pela API, com as instruções da Joana e o histórico da demanda lido do Estúdio.
- **A Joana do ChatGPT continua coordenando**: recebe o mesmo evento e pode complementar ou corrigir depois.

## 6. Caminho

| Passo | O que é | Custo | Quem decide |
|---|---|---|---|
| 1 | Gatilho imediato no lugar do agendador de 1 min (tira até 60 s) | zero | Renato autoriza a mudança no HML |
| 2 | Realtime na tela da Joana no lugar da sondagem de 20 s (tira até 20 s) | zero | Renato aprova a nova versão da tela (prévia por imagem) |
| 3 | Resposta direta pela API (atinge 10–15 s) | ≈ US$ 3/mês com gpt-5-mini | **Renato: contratar a chave de API, com limite de gasto** |
| 4 | Teste real com 30 mensagens, medido na tela | < US$ 0,10 | depois do passo 3 |

**Sem o passo 3 a meta não é atingível.** Os passos 1 e 2, sem custo, levam o caminho atual (95–136 s medidos) para a mediana de ≈ 80 s (de ≈ 20 s a 6 min, que é o tempo do ChatGPT).
