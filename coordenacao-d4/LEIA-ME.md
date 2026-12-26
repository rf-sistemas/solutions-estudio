# Coordenação dos desenvolvedores pela Joana (D4, 22/12/2026)

Liga a conversa do Estúdio à fila que já existe. **Laboratório: nada foi aplicado no HML, nenhum agente foi desbloqueado e nenhuma despesa foi criada.**
Correções do parecer D3 2d45925 (C-1 a C-10): [CORRECOES-D3.md](CORRECOES-D3.md).
Demanda sem autorização não ocupa a vez do D3 (26/12/2026): [VEZ-DO-D3.md](VEZ-DO-D3.md).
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
- **Só o assinado é usado:** teto, custo e validade saem do corpo assinado. A cada rodada o coordenador refaz, fora do banco, o texto e as ordens a partir dos dados que vai usar e compara com o SHA-256 assinado (`nucleo/conferencia.mjs`).
- **Nada escondido:** caractere invisível, excesso de linhas vazias ou de espaços é recusado no banco, na tela e no coordenador.
- **Custo:** cada acionamento é lançado, inclusive retomada. Com o custo por acionamento em R$ 0,00 hoje, o máximo assinado é R$ 0,00. Se a política passar a cobrar, nada sai até nova assinatura. O consumo de IA de cada agente não entra nessa conta, e o texto assinado diz isso.
- **Atos numerados:** autorizar, complementar e suspender são atos 1, 2, 3… da proposta. O número vai no corpo assinado (`ato=N`) e só o próximo vale. Suspender invalida tudo o que foi assinado antes, sem depender do relógio do aparelho. A suspensão fica em tabela só de inserção; mudar a coluna `estado` não reativa nada.
- **Contagem pela hora do servidor:** ordens e custos contam a partir da gravação da autorização no banco.
- **Saldo:** cada execução reserva a auditoria dela, item por item; a auditoria repetida e a correção só usam o que sobra. O Renato pode assinar um complemento (`COORDENA/1 complementar`) sem refazer a proposta.
- **Parecer do D3:** só vale pelo canal direto Ed25519. Não há exceção configurável.
- **Aprovação visual:** conferida ao emitir e a cada acionamento. Tetos de 24 h, janela e orçamento da Central continuam valendo por cima.
- **Permissões:** só a Joana propõe; só quem decide no projeto, com a passkey do Renato, autoriza; quem abriu a conversa pode suspender. Projeto sem repositório declarado é recusado (inclui os de cliente).
- **Desligado por padrão:** sem `config.d4_coordenacao`, tudo recusa.
- **Desligar** impede começar ordem de proposta, mas a rodada continua: vigia, retomada do que já tinha sido acionado e demandas comuns de D4 a D8.
- **D3 bloqueado** continua bloqueado na Central. Com o canal direto Ed25519 ativo e com chave, a auditoria é emitida para a rotina dele buscar, sem janela e sem acionamento. Sem o canal, a auditoria espera.

## Limites conhecidos

- **São duas assinaturas:** a da proposta e a da janela. As tarefas só existem depois da proposta autorizada, e a janela cita as tarefas. `sugerirJanela` monta o texto da janela; não abre nada.
- Suspender impede ordem nova e acionamento novo. O que já está em execução só para se o Renato interromper a ordem (INTERROMPER.md).
- Itens da mesma proposta andam em paralelo. Trabalho em sequência pede outra proposta depois da entrega.
- Enquanto houver mensagem do Renato sem resposta, os avisos esperam. Senão o aviso marcaria a mensagem dele como respondida.
- A passkey é conferida no banco (L-1, `custodia/sql/d1_passkey_banco.sql`) e de novo pelo coordenador (CO-07). Registro falso feito com a chave de serviço não vale na porta direta, no acionamento nem no reacionamento (LM-04, LM-05, LM-07). Sem o SQL do D1, a coordenação recusa tudo.
- Auditoria sem parecer válido ou cancelada não se repete sozinha: outra exige nova assinatura do Renato. Uma assinatura libera uma auditoria. Execução ou correção cancelada continua parada: pede proposta nova.
- Quem administra o banco e apaga a ÚLTIMA suspensão, contornando os gatilhos, não deixa número faltando. Só o aviso já enviado à conversa mostra que ela existiu. Apagar um ato do meio é percebido no banco, no coordenador e na custódia.
- Mesma família do limite acima (LM-02; IA-2 do parecer D3 edec6c6): quem administra o banco, com os gatilhos desligados, ainda consegue esconder da custódia uma ordem **não acionada** cuja autorização apagou, se apagar também a linha da ordem, ou todos os rastros dela: o vínculo (`d4_co_ordens`), a linha da fila (`d4_ac_demandas`) e o tipo ou a marca no texto. Apagar só o vínculo não basta mais: a fila mostra a ordem (CO-55). Se a ordem foi acionada, o custo lançado também acusa, a menos que seja apagado. Fechar isso de vez exige prova guardada fora do banco.
- A janela também é conferida no banco (L-2), já com a correção do campo ausente (LM-08).
- Relógio do aparelho mais de 1 minuto adiantado ou 10 minutos atrasado: a assinatura é recusada e a mensagem pede para acertar a hora.
- Quem tem a chave de serviço e apaga a autorização é detectado pela custódia do D1, não impedido.
- D4 a D8 ainda não têm emissor no PTS. A tarefa fica em `atribuida` depois da aprovação do D3, e a decisão final do Renato exige `aguardando_aprovacao`. `sql/d4_c8_registro.sql`, sobre a regra única do D1, faz a Central registrar esses estados a partir dos fatos dela, e o coordenador o chama a cada rodada. Sem ele aplicado, a chamada não faz nada.
- O patch do núcleo é da v17, a do `main`. Na v18 do D1 (041f6da) dois dos três trechos não encaixam: precisa ser refeito quando ela entrar.
- A autoria do commit no git (V-6) não é conferida aqui.

## Defeito encontrado e corrigido no canal do D4

Com duas ou mais tarefas na mesma conversa, o parecer do D3 era comparado com a última entrega da **conversa**, não da tarefa. O parecer certo perdia o efeito. `sql/d4_canal_varias_tarefas.sql` muda essa linha. O caso CO-18 reprova sem ela.

## Ordem de aplicação (só com autorização do Renato)

1. `sql/conferir-antes.sql` e `autonomia-d4/sql/d4_s20_conferir_antes.sql` (só leitura).
2. Os 15 passos de [ORDEM-HML.txt](ORDEM-HML.txt), um de cada vez. Parar na primeira recusa.
3. O patch de barreiras de `acionamento-d4/proposta-d1` (aceite do D1).
4. Rota: `rota/estudio-joana.patch` + `rota/coordenacao.ts`; a função passa `{ rpc, conferir }` com a chave fixada do Renato.
5. Joana: `proposta-d1/nucleo-v17-propor-ordens.patch` (Estúdio) e `mcp/coordenacao-mcp.ts` (ChatGPT). As ferramentas da Joana do Estúdio dependem também da chave `ferramentas`, do D1.
6. Agendar `coordenar(...)` (`nucleo/coordenador.mjs`) no lugar da rodada do acionamento. Um só despachante: a vez exclusiva é a mesma.
7. Por último, `config.d4_coordenacao = {"ligado": true, "login_joana": "<uuid do login da Joana no MCP>"}`.

Volta: `ligado: false` para as propostas na hora. Para remover, suspenda o que estiver em vigor e use a segunda coluna de [ORDEM-HML.txt](ORDEM-HML.txt), de baixo para cima, incluídas as voltas da janela, da passkey e de D4 a D8 como executores. As autorizações assinadas ficam no esquema `d4_guarda`, e reaplicar as devolve ([CORRECOES-F.md](CORRECOES-F.md)).

## Pendências por dono

- **Renato:** autorizar a aplicação; ativar D4 a D8 no Registro e na política; ativar o canal direto Ed25519 do D3 com a chave dele; decidir quais projetos os emissores `d1-orq-hml` e `revisor-auto-hml` alcançam (C-8); assinar as janelas.
- **D1:** aceitar D4 a D8 como executor em `pts_hml_joana`; revisar o patch do núcleo e o módulo do MCP; aplicar o patch de barreiras; confirmar a junção com o main ([CORRECOES-F.md](CORRECOES-F.md)).
- **D7 e D8:** tela da proposta ([CONTRATO-TELA.md](CONTRATO-TELA.md)).
- **D3:** conferir as correções F-1 a F-6 ([CORRECOES-F.md](CORRECOES-F.md)).

## Testes

`bash coordenacao-d4/testes/rodar.sh`, `mutacoes.sh` e `d3.sh original|ajustado|c9|c8-c9|rj|rj-ajustado` (os testes do D3), na raiz. Saídas em `evidencias/`.
O modelo de IA, os agentes, o D3 e a ativação de D4 a D8 são simulados. Banco, Central, canal, distribuidor, Registro, núcleo da Joana e rota são o código real.
