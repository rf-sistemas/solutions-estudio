# Leitura do ritmo pelo MCP (D4, 25/12/2026)
Preparado e testado em laboratório. **Não aplicado no HML.**

## O defeito
O ritmo do D1 (`ad4908c`) mudou o intervalo informado no painel (`pts_central('painel')`). O `central_janela` do MCP lê outra função, `pts_central_leitura('janela')`, que ficou com o valor fixo do canal.
Com a sessão encerrada e comprovada, o painel diz 0 e o MCP diz 30 no D3 e 10 no D1. O teste RC-18 do ritmo não pegou porque alimentava o conector com o painel.
Só a informação está errada: quem decide o acionamento já usa a regra do ritmo. O efeito é a Joana ser orientada a esperar sem necessidade.

## A correção
`sql/leitura_ritmo.sql` troca um trecho de `pts_central_leitura`: o intervalo informado passa pela mesma função do painel, `d1_sessao_encerrada`. Em falha, dúvida, reenvio, impedimento, agente ocupado ou ritmo desligado, vale o intervalo do canal.
Cria `pts_hml.d4_intervalo_informado`, sem permissão para nenhum papel da API. Ela existe para a leitura não quebrar se o ritmo for retirado antes: sem o ritmo, informa o canal.
Não muda: `pts_central`, `pts_central_d4`, canais, tetos, política, travas, gatilhos, permissões, dados e o conector (nenhuma publicação de função).

## Como aplicar, depois do parecer do D3 e da autorização do Renato
1. `sql/conferir.sql`: itens 1 a 6 = t e 7 = f. O 8 mostra a divergência.
2. `sql/leitura_ritmo.sql`. Pode ser com a janela aberta. Recusa qualquer estado diferente do conferido.
3. `sql/conferir.sql`: 1 a 5 = t, 6 = f, 7 = t, 8 = t.

Volta: `sql/leitura_ritmo_volta.sql`, antes ou depois da volta do ritmo, também com a janela aberta. O texto fica idêntico ao original.
Reaplicar `supabase/pts_hml_v15_leitura_mcp.sql` apagaria a correção; nesse caso, basta aplicar `leitura_ritmo.sql` de novo.

## Provas
`testes/rodar.sh` (10 casos) e `testes/mutacoes.sh` (8 defeitos plantados); saídas em `evidencias/`. PostgreSQL 16, sobre a bancada do D1 (`2b9e43f`), com o leitor do conector v31.
Limite: a instalação em PostgreSQL 17 não foi testada aqui. No HML (17) só foi provado, lendo, que a regra roda em transação só de leitura, como o MCP a chama.
