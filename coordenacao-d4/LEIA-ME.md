# Coordenação dos desenvolvedores pela Joana (D4, 22/12/2026)

Liga a conversa do Estúdio à fila que já existe. **Laboratório: nada foi aplicado no HML, nenhum agente foi desbloqueado e nenhuma despesa foi criada.**
Base: `claude/d4-correcoes-rt` e3c7449. O canal e a Joana v1.7 dos testes são os do `main` 3a314c8.

## O fluxo, passo a passo

| Passo | Quem faz hoje | Situação |
|---|---|---|
| Renato conversa com a Joana | canal `estudio_joana` + Joana integral v1.7 (D1) ou ChatGPT (MCP) | já existe |
| Joana transforma a análise em proposta | nada: a Joana só descrevia o próximo passo | **faltava:** op `propor` |
| Renato autoriza | passkey existe para janela, cadastro e decisão, não para isto | **faltava:** `COORDENA/1`, op `autorizar` |
| Proposta vira tarefa, vínculo e demanda | três portas soltas | **faltava a ligação:** op `ligar` chama as três |
| Maestro distribui e emite | despachante D4–D8, distribuidor do D1, assinatura da Joana, travas da Central | já existe |
| Desenvolvedor executa | acionamento, recebimento, retomada | já existe |
| D3 audita | o distribuidor abria a auditoria, mas nenhuma rodada emitia a ordem | **faltava:** D1 a D3 na mesma rodada |
| Correção volta ao autor, com nova auditoria | regra do distribuidor (até 3 rodadas) | já existe |
| Joana acompanha e avisa | os fatos chegavam à conversa, sem aviso dela | **faltava:** `acompanhar` e `comunicar` (texto fixo, sem IA) |
| Renato aprova e publica | `decisao-segura-d4` | já existe, não foi tocado |

## O que garante cada limite

- **Assinatura:** o Renato assina o texto que lê, com itens, teto de ordens, custo máximo e validade. A rota confere a passkey e o coordenador confere de novo a cada rodada. Cada assinatura vale uma vez.
- **Ordem igual ao autorizado:** o banco calcula destino, tipo, tarefa e texto de cada ordem. O gatilho desfaz qualquer ordem diferente, por qualquer rota que a ligue à proposta.
- **Custo:** com o custo por acionamento em R$ 0,00 hoje, o máximo assinado é R$ 0,00. Se a política passar a cobrar, nada sai até nova assinatura. Tetos de 24 h, janela e orçamento da Central continuam valendo por cima.
- **Permissões:** só a Joana propõe; só quem decide no projeto, com a passkey do Renato, autoriza; quem abriu a conversa pode suspender. Projeto sem repositório declarado é recusado (inclui os de cliente).
- **Desligado por padrão:** sem `config.d4_coordenacao`, tudo recusa.
- **D3 bloqueado** continua bloqueado: a entrega fica registrada e a auditoria espera.

## Limites conhecidos

- **São duas assinaturas:** a da proposta e a da janela. As tarefas só existem depois da proposta autorizada, e a janela cita as tarefas. `sugerirJanela` monta o texto da janela; não abre nada.
- Suspender impede ordem nova e acionamento novo. O que já está em execução só para com ordem de parar ou cancelar.
- Itens da mesma proposta andam em paralelo. Trabalho em sequência pede outra proposta depois da entrega.
- Enquanto houver mensagem do Renato sem resposta, os avisos esperam. Senão o aviso marcaria a mensagem dele como respondida.
- O banco não confere ECDSA: quem tem a chave de serviço grava uma linha falsa, mas o coordenador não a usa (CO-07).
- `aceitar_sem_ed25519` é decisão do Renato. Sem ela, o parecer do D3 só anda pelo canal direto Ed25519.
- D4 a D8 ainda não têm emissor no PTS. A tarefa fica em `atribuida` depois da aprovação do D3, e a decisão final do Renato exige `aguardando_aprovacao`. Alguém precisa registrar esses estados (ver pendências).
- A autoria do commit no git (V-6) não é conferida aqui.

## Defeito encontrado e corrigido no canal do D4

Com duas ou mais tarefas na mesma conversa, o parecer do D3 era comparado com a última entrega da **conversa**, não da tarefa. O parecer certo perdia o efeito. `sql/d4_canal_varias_tarefas.sql` muda essa linha. O caso CO-18 reprova sem ela.

## Ordem de aplicação (só com autorização do Renato)

1. `autonomia-d4/sql` (fila, central segura, projeto, ordem única) e `acionamento-d4/sql/d4_acionamento.sql`, se ainda não estiverem.
2. `proposta-d1/pts_hml_joana_d4_d8.sql` (aceite do D1) e o patch de barreiras de `acionamento-d4/proposta-d1`.
3. `sql/d4_canal_varias_tarefas.sql`, depois `sql/d4_coordenacao.sql`.
4. Rota: `rota/estudio-joana.patch` + `rota/coordenacao.ts`; a função passa `{ rpc, conferir }` com a chave fixada do Renato.
5. Joana: `proposta-d1/nucleo-v17-propor-ordens.patch` (Estúdio) e `mcp/coordenacao-mcp.ts` (ChatGPT). As ferramentas da Joana do Estúdio dependem também da chave `ferramentas`, do D1.
6. Agendar `coordenar(...)` (`nucleo/coordenador.mjs`) no lugar da rodada do acionamento. Um só despachante: a vez exclusiva é a mesma.
7. Por último, `config.d4_coordenacao = {"ligado": true, "login_joana": "<uuid do login da Joana no MCP>"}`.

Volta: `ligado: false` para na hora; `sql/d4_coordenacao_volta.sql` remove tudo e recusa se houver proposta autorizada vigente.

## Pendências por dono

- **Renato:** autorizar a aplicação; ativar D4 a D8 no Registro e na política; liberar o D3; decidir `aceitar_sem_ed25519`; assinar as janelas.
- **D1:** aceitar D4 a D8 como executor em `pts_hml_joana`; revisar o patch do núcleo e o módulo do MCP; aplicar o patch de barreiras; decidir com o Renato quem registra os estados do PTS para D4 a D8.
- **D7 e D8:** tela da proposta ([CONTRATO-TELA.md](CONTRATO-TELA.md)).
- **D3:** auditar este ramo.

## Testes

`bash coordenacao-d4/testes/rodar.sh` e `bash coordenacao-d4/testes/mutacoes.sh`, na raiz. Saídas em `evidencias/`.
O modelo de IA, os agentes, o D3 e a ativação de D4 a D8 são simulados. Banco, Central, canal, distribuidor, Registro, núcleo da Joana e rota são o código real.
