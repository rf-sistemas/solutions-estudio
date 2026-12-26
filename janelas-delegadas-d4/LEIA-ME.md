# D4 · janelas delegadas à Joana nativa (TSK-20261217-G1EB1T)

Laboratório. Nada aplicado no HML nem em produção, sem PR, sem despesa. Nasce desligado. Base `88d94fd`; Joana nativa v1.8.3-r5 do D1 (`ee03e69`), e ainda a r4 (`7049125`). Complementa a `5bc62c8`; as últimas mudanças estão em "Cadastro válido e novo B-1" e "J-1, J-2 e J-3".

## O que muda
Hoje toda janela exige a passkey do Renato, só existe uma por vez, e ordem que ficou pendente não sai sozinha.
Com a peça, o Renato assina **uma** delegação e a Joana cuida do resto:

`DELEGACAO-JANELA/1 joana-nativa | desenvolvedor-3 janela=2 dia=6 horas=12 | dev1-claude janela=6 dia=24 horas=12 | projetos * | custo 0 | ate permanente`

| Pedido | Como ficou |
|---|---|
| Delegação permanente e revogável | `ate permanente` ou data final. Revogar é na hora e sem assinatura (painel ou conversa). Trocar a passkey registrada também a invalida |
| Janela por desenvolvedor | Uma linha de `pts_hml.janelas` por agente. Abre quando há trabalho; renova 30 min antes do fim ou com a quantidade usada; fecha com 60 min sem trabalho. Renovar é uma transação só: a antiga só fecha se a nova abrir |
| Agentes juntos | D1 e D3 têm janelas próprias e são acionados ao mesmo tempo |
| Tetos configuráveis | Vale o menor entre o assinado, o ajuste (`limitar`), a política da Central e o canal. Quantidade usada renova; teto do dia faz a ordem **esperar**, não ficar impedida |
| Continuidade | Terminou uma ordem, a próxima já assinada e pendente volta para a fila de reacionamento que a Central já tem. A função confere a assinatura de novo antes de disparar |
| Capacidade 24, 50, 100 ou 200 | Uma assinatura do Renato muda o nível. Ver abaixo |
| Prontidão real | Conferida antes de abrir e antes de cada disparo. Ver abaixo |
| Demais desenvolvedores | `jd_prontidao(agente)` diz o que falta e com quem está. Cadastrado isso **antes**, o Renato assina a delegação com o agente dentro, sem mudar código |

## Capacidade
`CAPACIDADE-JANELA/1 nivel=100 | desenvolvedor-3 janela=20 dia=50 | dev1-claude janela=50 dia=100 | custo 0`

- Instalar não muda nada: continua 24 em 24 h e 12 por janela. Para usar mais, o Renato assina **a capacidade e depois a delegação** com os novos números.
- Uma assinatura acerta junto a política (`teto_24h`, `max_janela`), o limite do canal, o limite diário da nativa e os máximos que a tela e o validador leem. Bloqueio, custo e orçamento não mudam. Janelas da Joana abertas são trocadas na mesma transação. Com janela do Renato aberta, é recusada.
- Agente não citado só muda se estiver acima do nível novo. Reduzir vale na hora. A volta devolve os valores de antes.
- **O plano continua mandando.** Cada rotina aceita 30 disparos por hora e a conta, 100 (https://code.claude.com/docs/en/routines). Acima de 30 por hora a ordem espera. Se o plano recusar (429), ela volta a esperar 15, 30, 60 e depois 120 min, sem impedimento nem pausa.
- O intervalo do canal também limita: 10 min dá até 144 por dia, 30 min dá 48. `pratico`, na situação, mostra o número real.
- **Despesa:** a peça não compra nada. Com os créditos de uso da conta Claude ligados, porém, o excedente do plano seria cobrado. O Renato precisa conferir que estão desligados antes de subir o nível.

## Prontidão real (achados 1 a 3 do D8)
| Item | Quem confere | Falta quando |
|---|---|---|
| Interruptor e perfil (D4 a D8) | banco | peça ausente, interruptor desligado ou perfil inativo. Pausa, credencial e horário individual também seguram |
| Endereço e token da rotina | função | ausente ou fora do formato |
| Identidade na ponte | função | arquivo `ponte/v2/chaves/<rotina>.json` ausente, de outro agente, inativo ou sem chaves, ou selo ausente. O D3 usa o canal direto: vale a chave ativa no banco |
| Delegação de ordens da Joana | função | assinatura do arquivo não confere, agente fora da lista ou chave dela vencida |
| Conector da Joana | função | fora do ar ou sem o agente na lista |

- A função mede a cada ciclo (2 min) e grava só sim ou não e um código curto; segredo nenhum sai dela. A conferência vale 15 min (`prontidao_min`). Vencida ou nunca feita, conta como não pronto.
- Com item faltando: a janela não abre, a ordem não é solta, o disparo é recusado **antes** de registrar, nada é gasto e nada vira impedimento. Quando o item volta, a ordem sai sozinha.
- `central.ts` da proposta confere endereço e token antes de registrar, inclusive em janela assinada pelo Renato. Nela, fora da delegação, a ordem fica pendente e a retomada continua a de hoje.

## Correção do B-1
Achado reproduzido pelo D1 em `029bc091`. A base é a proposta dele (`b1-limitar.patch`), só em `sql/janelas_delegadas.sql`: rodada e operação `limitar`.

| Situação | Antes | Agora |
|---|---|---|
| Teto do dia usado, ordem esperando, janela parada 60 min | fechava como "sem trabalho" e a ordem não saía mais | fecha como "limite de 24 h usado"; liberado o saldo, a janela reabre e a ordem sai |
| Saldo libera (ou o Renato devolve o limite) no mesmo minuto em que a janela completa 60 min parada | a proposta do D1 ainda perdia a ordem | a janela ganha mais um prazo e a ordem sai |
| Reduzir `janela` ou `horas` com a janela aberta | a antiga seguia valendo | é trocada na hora; se não couber outra, fecha |
| Reduzir com um disparo sendo gravado | a resposta não esperava | espera o disparo, como em revogar |
| Reduzir um campo depois de outro | o segundo apagava o primeiro | cada campo fica (voltar ao assinado: ver L-1, abaixo) |
| `limitar` pela rotina | desfazia a redução do Renato | recusado (`so_renato`) |

- A troca começa contagem nova: com 5 de 6 usados e redução para 2, ainda podem sair 2, dentro do teto do dia. "Por janela" continua renovando até o teto do dia; quem limita o total é `dia`.
- Reversão só desta correção: `git revert` do commit. Com a peça já instalada, volta completa e reinstalação da versão anterior.

## Correção do R-1 e do L-1
Achados do parecer do D3 (`f313bee`, solutions-tests).

| Situação | Antes | Agora |
|---|---|---|
| Ordem esperando atrás de tarefa de mais de 60 min | a janela fechava como "sem trabalho" e a ordem ficava parada, sem aviso | a janela segue aberta e a ordem sai sozinha quando a tarefa termina |
| Prontidão volta por volta do minuto 60 da janela parada, com ou sem evento de mudança | idem | a ordem sai |
| `limitar` com campo vazio, nome errado ou sem campo | respondia 200 e apagava as reduções | 422 (`campo`), nada muda; a rota do painel repassa o campo errado em vez de descartá-lo |
| Voltar ao assinado | bastava não mandar campo | só com `{"restaurar": true}`, sozinho, e só pelo Renato |

- R-1: é a linha proposta pelo D3, sem alteração. A janela não fecha como "sem trabalho" enquanto houver ordem assinada, válida, nunca acionada, não suspensa e que a delegação aceite. O que não pode sair não segura a janela, e ordem que vence a solta.
- `testes/espera.test.mjs` prova tarefas de 62, 240 e 840 min (D1), 90 e 240 min (D3) e três tarefas de 90 min em sequência.
- O último trecho do B1-04 do D1 chamava `limitar` sem campo para voltar ao assinado. O L-1 proíbe isso, então ele passou a usar `restaurar: true`. É a única diferença da cópia para o original.

## Correção do F-4 e o F-1 do D1
Achado do parecer do D3 (`4e897f1`, solutions-tests), em `nativa/janelas.mjs`. "Retome as janelas do D1 mediante aprovação do Bruno" tirava a pausa e a ordem saía, sem a aprovação.

| Frase | Abrir, renovar e retomar | Encerrar e pausar |
|---|---|---|
| "mediante", "desde que", "contanto que", "sujeito a", "condicionado a", "dependendo de" | dúvida: nada muda e a resposta diz o trecho | dúvida, como já era com "se" e "quando" |
| Consentimento ainda não dado: "com o aval do Bruno", "para o Bruno aprovar" | dúvida | vale na hora |
| Prazo futuro: "na segunda", "às 18h30", "daqui a 2 horas", "até as 18h" | dúvida | vale na hora ("amanhã" e "às 18h" já eram dúvida) |
| A condição em outra frase da mensagem, ou entre aspas | dúvida | vale na hora |
| Fato já dito: "o Bruno já aprovou" | vale | vale |

- Na dúvida, soltar trabalho espera, e o freio funciona. O D3 deixou "com o aval" para o D4 decidir: ficou como dúvida.
- Pedido de desenvolvimento junto de "abra a janela" segue o caminho de antes: a condição do pedido é conferida pela nativa.
- "Retome as janelas do D1 hoje" não era reconhecido, porque o leitor lia "1 h" em "D1 hoje". Corrigido junto.
- F-1: `painel/capacidade-painel.patch` e o PN-03 são os do D1 (`db48190`), trazidos sem alteração.

## Cadastro válido e novo B-1
Decisão do Renato de 26/12/2026: agente sem cadastro válido não integra autorização efetiva, e o recadastro não reativa autorização antiga. Pedido e aceite do D7 em `09d49e6` (CD-01 a CD-08). Em `sql/janelas_delegadas.sql`.

| Situação | Antes | Agora |
|---|---|---|
| Delegação cita agente sem canal, sem identidade ativa e na validade, ou sem limites aprovados | registrada; ele passava a valer sozinho no dia do cadastro | 422 (`agente`), nada é registrado, nem para os outros, e a delegação que valia continua |
| Agente perde o cadastro e volta, mesmo sem rodada no intervalo | voltava pela assinatura antiga | não abre por comando nem pela rodada; só com assinatura feita depois do recadastro. Os outros seguem |
| Ele tinha janela aberta | continuava | a rodada fecha a dele; a ordem espera, sem gastar e sem virar impedimento |

- Conta como perda: canal apagado ou com outra identidade, identidade desligada ou vencida, limites retirados ou inválidos. **Renovar a validade da identidade antes do vencimento não derruba nada; depois do vencimento, pede assinatura nova.** O `desativar-dN.sql` do D7 desliga a identidade, então também pede; para parar por pouco tempo, use pausar.
- Não conta: capacidade, limite, intervalo, liga e desliga do canal, troca do token, bloqueio, pausa, desligar e ligar a peça.
- Como funciona: cada agente tem uma marca que sobe quando o cadastro cai ou é refeito (`jd_cadastro`); a delegação guarda a marca do dia da assinatura (`jd_autorizados`). Marcas diferentes, não vale. Três gatilhos novos (canal, identidade e política) só anotam, não impedem nem mudam gravação nenhuma, e saem com a volta.
- Na situação, quem saiu aparece com `assinado` nulo e a falta "nova assinatura", no código `fora_da_delegacao`, que a tela já trata.

**B-1 do parecer `33a8867` do D3**, em `nativa/janelas.mjs`. "Retome as janelas do D1 com o visto do Bruno" ainda tirava a pausa. Para retomar, o que sobra da frase agora tem de estar numa lista fechada. É a lista do `aplicar-d4.mjs` do D3, com três diferenças do D4:
1. Vale para todas as frases da mensagem. A linha original só rodava com uma frase: "Bom dia! Retome as janelas do D1 com o visto do Bruno." ainda acionava.
2. Vale também para o que está entre aspas.
3. Aceita "para" ("Volte a abrir janelas para o D1") e saudações e agradecimentos comuns.

Abrir e renovar ficam como estavam. Frase desconhecida ao retomar vira dúvida: nada muda e a resposta diz o trecho.

## J-1, J-2 e J-3
Parecer `9561940` do D3 sobre a `69eb3e6` (na `c45a63f`). Aplicados com o `aplicar-d4.mjs` dele, sem alteração.

| Achado | Antes | Agora |
|---|---|---|
| J-1: "Retome as janelas do D1, o D3 já aprovou" (também "já aprovado pelo D3" e "tudo certo com o D3") | mexia no D1 e no D3 | só no D1. Vale para retomar, abrir, renovar e encerrar |
| J-2: o cadastro muda no instante em que a assinatura é gravada | a assinatura podia valer depois da correção | a gravação inteira é desfeita e a delegação de antes continua; ao repetir, sai a recusa certa |
| J-3: "Retome as janelas do D1. O Bruno já aprovou?" | tirava a pausa | dúvida: nada muda |

- Resta do J-1: outras formas de citar o autor na mesma frase, como "Abra a janela do D1, aprovado pelo D3" (sem "já"), ainda valem para os dois em abrir, renovar e encerrar, dentro dos limites assinados. Em retomar, viram dúvida.
- Não tratados, por não estarem na ordem: J-4, J-5 e J-6. O J-5 precisa ser fechado antes de incluir D4 a D8.

## Proteções
- A passkey é conferida no banco ao registrar e a cada abertura. A chave de serviço sozinha não cria nem amplia delegação.
- Uma janela por agente e um disparo por ordem, por trava do banco, com qualquer número de chamadas ao mesmo tempo.
- A janela assinada pelo Renato prevalece sobre a da Joana. Encerrada por ele, a Joana não reabre até ele mandar retomar.
- Três falhas seguidas pausam só aquele agente e geram alerta. Custo acima de zero é recusado. Toda mudança fica em `jd_eventos`, que não se altera.

## Arquivos
- `sql/janelas_delegadas.sql` (núcleo), `retomada_nativa.sql` (opcional: chama a nativa para pedido que nem ordem tem ainda), `ligar.sql`, `desligar.sql`, `conferir.sql`
- `sql/janelas_delegadas_volta.sql`, `retomada_nativa_volta.sql`
- `nativa/janelas.mjs` + `nativa/nativa-r5.patch` (ou `nativa-r4.patch`): proposta ao D1 sobre `encaminhar.mjs` e `index.ts`. O código do D1 não foi alterado
- `painel/capacidade-painel.patch` e `painel/prontidao-edge.patch` + `prontidao.mjs`: propostas ao D1 para `ordens-core.mjs`, `atividade.html` e a função `pts-hml`, nesta ordem. Entram na `8712f73` e na v2.14-d3 (`8c5430d`); o `main` tem a função mais antiga e não serve de base
- `painel/conector-saude.patch`: uma linha na saúde do conector (v28), com a lista de agentes que ele aceita. D1, D2 e D3 não dependem dela; ao incluir D4 a D8, atualizar essa lista junto
- `cliente/delegacao.mjs`: texto, ordem e rotas para a tela (D7) e a função `pts-hml` (D1)
- `testes/rodar.sh` (145 na r5, 142 com `NATIVA_V=r4`), `mutacoes.sh` (142; `PARTE=0 DE=5` divide, `SO='^cadastro'` filtra). `b1.test.mjs` traz os 12 casos do D1 (uma linha adaptada no B1-04, pelo L-1); `limites.test.mjs` traz mais 10 e `espera.test.mjs`, 10 do R-1, `regressao.sh` (`MODO=ligado|desligado`), `estado-hml.sh`; saídas em `evidencias/` (`r9-1.txt`: bancada do D1 com a nativa r9.1; `f4-antes-depois.txt`: ordem real na fila; `tela-d7.txt`: aceite do cadastro e tela do D7; `j1-j3.txt`: só os testes afetados por J-1 a J-3, as demais saídas são da `69eb3e6`)

## Ordem de instalação (só com autorização do Renato)
Passo a passo atual, com a nativa r9.1, os limites de até 200 e a volta: `ROTEIRO-INSTALACAO.md`. Abaixo, o resumo da peça.
1. `d1_chave_renato()`, `d1_passkey_banco.sql` e, se for usado, `d1_janela_passkey.sql` (`8712f73`), que ainda não estão no HML. O último entra **antes** desta peça; se entrar depois, o `conferir.sql` acusa.
2. Nenhuma janela aberta. 3. `janelas_delegadas.sql` e `conferir.sql` (tudo `t`).
4. Função `pts-hml` com as duas propostas e as rotas do painel; tela de assinatura. Sem a medição da função nenhum agente fica pronto e a Joana não abre janela. As janelas assinadas pelo Renato seguem como hoje.
5. Função nativa com o encaixe; depois `retomada_nativa.sql`. 6. O Renato assina a capacidade (se quiser mais de 24) e a delegação. 7. `jd_prontidao` de cada agente sem faltas. 8. `ligar.sql`.

D4 a D8: antes, o pacote de acionamento e o cadastro do D7 (`a9b6654`). O roteiro do D7 cita a Central v2.13; a base certa é a **v2.14-d3**, senão o D3 perde o canal direto (achado 4 do D8; dono, D7). `dia_inteiro.sql` do D7 já está incorporado e deve ser pulado (achado 5).

## Reversão
- Parar na hora: `desligar.sql` fecha só as janelas da Joana. Quem já está trabalhando termina.
- Remover: sem janela aberta, `janelas_delegadas_volta.sql`. Funções, permissões, gatilhos, configuração e agenda voltam idênticos; a trilha fica em `d4_guarda`. Com a retomada instalada, a volta geral também a remove.
- A função nativa volta com a r5 (ou r4) do D1. O encaixe com o banco removido também funciona: segue como hoje.

## Para o D3 olhar com atenção
1. **Lista de tarefas do D3.** A guarda dele exige a tarefa no escopo assinado pelo Renato. Na janela delegada a lista sai das ordens assinadas para o D3, dentro dos projetos da delegação. É uma assinatura do Renato para o conjunto, e não mais uma por tarefa.
2. **Ordem pendente sai sozinha.** A JANELA/2 dizia que não. Vale só em janela delegada, para ordem válida e nunca acionada.
3. **Quem abre.** O banco não confere a assinatura Ed25519 da Joana. Dentro da delegação, basta a chave de serviço para abrir; os limites assinados é que contêm.
4. **Disparo repetido (achado, já existia).** Dois ciclos da função `pts-hml` ao mesmo tempo podiam disparar a mesma ordem duas vezes. A trava nova impede isso nas janelas delegadas. Nas demais continua como está, e um ciclo sobreposto ainda pode registrar impedimento por intervalo numa ordem recém-disparada: dono, D1.
5. **Caso de fronteira da prontidão: fechado** com o R-1. **Resta um, à parte e não mexido:** a ordem que fica fora dos projetos da delegação não segura a janela (é o aceite do D3). Se depois o Renato assinar outra delegação que inclua aquele projeto, a ordem antiga só sai quando alguém abrir a janela por comando ou chegar trabalho novo. Já era assim antes.
6. **Falta de prontidão nunca impede.** A ordem espera até vencer. O motivo aparece na situação e em um evento por mudança.
7. **Achado na r5 (dono, D1).** "Não encaminhe esse pedido nem abra a janela do D1" escapa do veto da r5, por causa do "nem". Com "ainda e não abra" funciona. O encaixe não abre janela nesse caso, mas o pedido pode ser encaminhado.

8. **Cadastro e B-1 (esta entrega).** As três diferenças em relação ao `aplicar-d4.mjs`, acima. Quatro testes antigos delegavam agente ainda sem cadastro (JD-14, PR-04, PR-11) ou contavam as tabelas da guarda (IN-02): agora cadastram antes de assinar e contam 7. Nenhuma outra expectativa mudou.

## Limites
- Mudança de cadastro feita com os gatilhos desativados e devolvida do mesmo jeito, sem nenhuma rodada no intervalo, não deixa rastro. Só o administrador do banco consegue fazer isso.
- O token da rotina é conferido por existir e o endereço pelo formato. Saber se o token é aceito exigiria um disparo de verdade.
- A falta na lista de ordens da Joana segura o agente também para ordens assinadas pelo próprio Renato, dentro das janelas da Joana.
- A rota do ciclo em `index.ts` foi conferida por leitura do texto; a medição e a `central.ts` foram executadas. Nada rodou em Deno publicado.
- O intervalo mínimo de cada canal continua valendo entre uma ordem e outra. A validade da ordem não é estendida: vencida enquanto espera, precisa de nova.
- O D3 não acorda com duas ordens dele abertas ao mesmo tempo (regra atual dele). Se as duas chegarem antes de ele acordar, esperam.
- Testado em PostgreSQL 16. Modelo, disparo, relógio e passkey são simulados.
- Regressão do D1: nenhuma falha. Diferenças esperadas: SQ-01 e DG-02 comparam com um banco sem a peça; EN-13 exige recusar "abra a janela do D1", o que com a peça ligada passa a ser atendido.
