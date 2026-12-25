# D4 · janelas delegadas à Joana nativa (TSK-20261217-G1EB1T)

Laboratório. Nada aplicado no HML nem em produção, sem PR, sem despesa. Nasce desligado. Base `88d94fd`; Joana nativa v1.8.3-r4 do D1 (`7049125`).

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
| Demais desenvolvedores | `jd_prontidao(agente)` diz o que falta (canal, credencial, política, delegação). Cadastrado isso, funciona sem mudar código |

## Proteções
- A passkey é conferida no banco ao registrar e a cada abertura. A chave de serviço sozinha não cria nem amplia delegação.
- Uma janela por agente e um disparo por ordem, por trava do banco, com qualquer número de chamadas ao mesmo tempo.
- A janela assinada pelo Renato prevalece sobre a da Joana. Encerrada por ele, a Joana não reabre até ele mandar retomar.
- Três falhas seguidas pausam só aquele agente e geram alerta. Custo acima de zero é recusado. Toda mudança fica em `jd_eventos`, que não se altera.

## Arquivos
- `sql/janelas_delegadas.sql` (núcleo), `retomada_nativa.sql` (opcional: chama a nativa para pedido que nem ordem tem ainda), `ligar.sql`, `desligar.sql`, `conferir.sql`
- `sql/janelas_delegadas_volta.sql`, `retomada_nativa_volta.sql`
- `nativa/janelas.mjs` + `nativa/nativa-r4.patch`: proposta ao D1 sobre `encaminhar.mjs` e `index.ts`. O código do D1 não foi alterado
- `cliente/delegacao.mjs`: texto, ordem e rotas para a tela (D7) e a função `pts-hml` (D1)
- `testes/rodar.sh` (59), `mutacoes.sh` (40; `PARTE=0 DE=2` divide), `regressao.sh` (`MODO=ligado|desligado`), `estado-hml.sh`; saídas em `evidencias/`

## Ordem de instalação (só com autorização do Renato)
1. `d1_chave_renato()` e `d1_passkey_banco.sql` (`8712f73`), que ainda não estão no HML. 2. Nenhuma janela aberta. 3. `janelas_delegadas.sql` e `conferir.sql` (tudo `t`).
4. Rotas do painel e tela de assinatura. 5. Função nativa com o encaixe; depois `retomada_nativa.sql`. 6. O Renato assina a delegação. 7. `ligar.sql`.

## Reversão
- Parar na hora: `desligar.sql` fecha só as janelas da Joana. Quem já está trabalhando termina.
- Remover: sem janela aberta, `janelas_delegadas_volta.sql`. Funções, permissões, gatilhos, configuração e agenda voltam idênticos; a trilha fica em `d4_guarda`. Com a retomada instalada, a volta geral também a remove.
- A função nativa volta com a r4 do D1. O encaixe com o banco removido também funciona: segue como hoje.

## Para o D3 olhar com atenção
1. **Lista de tarefas do D3.** A guarda dele exige a tarefa no escopo assinado pelo Renato. Na janela delegada a lista sai das ordens assinadas para o D3, dentro dos projetos da delegação. É uma assinatura do Renato para o conjunto, e não mais uma por tarefa.
2. **Ordem pendente sai sozinha.** A JANELA/2 dizia que não. Vale só em janela delegada, para ordem válida e nunca acionada.
3. **Quem abre.** O banco não confere a assinatura Ed25519 da Joana. Dentro da delegação, basta a chave de serviço para abrir; os limites assinados é que contêm.
4. **Disparo repetido (achado, já existia).** Dois ciclos da função `pts-hml` ao mesmo tempo podiam disparar a mesma ordem duas vezes. A trava nova impede isso nas janelas delegadas. Nas demais continua como está, e um ciclo sobreposto ainda pode registrar impedimento por intervalo numa ordem recém-disparada: dono, D1.

## Limites
- A Central aceita no máximo 12 acionamentos por janela e 24 em 24 h por agente (`_central_politica`). A peça não mexe nisso; passar de 24 pede decisão do Renato.
- O intervalo mínimo de cada canal continua valendo entre uma ordem e outra. A validade da ordem não é estendida: vencida enquanto espera, precisa de nova.
- O D3 não acorda com duas ordens dele abertas ao mesmo tempo (regra atual dele). Se as duas chegarem antes de ele acordar, esperam.
- Testado em PostgreSQL 16. Modelo, disparo, relógio e passkey são simulados.
- Regressão do D1: nenhuma falha. Diferenças esperadas: SQ-01 e DG-02 comparam com um banco sem a peça; EN-13 exige recusar "abra a janela do D1", o que com a peça ligada passa a ser atendido.
