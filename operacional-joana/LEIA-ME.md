# Joana sem depender do Renato para ler a Central (D1, ordem urgente de 24/12/2026, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, publicado, mesclado ou ligado. Base: o ritmo pós-piloto `ad4908c`, sem retrabalho.
Falta: auditoria do D3 neste delta e aprovação assinada do Renato.

## O que resolve

| Pedido | Como |
|---|---|
| 1. Acesso permanente e autorizado pelo conector | ferramenta nova `estado_operacional` no mcp-estudio, com o login e o `mcp_acessos` de hoje. No banco, `public.joana_operacional(jsonb)`, só leitura e só para a `service_role` (a Edge). Traz também as proteções que o Renato conferia à mão: S20, guardas da JANELA/2 e do piloto, C-8, canais e emissores do D1 e do D3, piloto e ritmo |
| 2. Fim das chamadas repetidas e do limite de 60/h | uma chamada traz o que pedia `central_janela`, `central_fila`, `central_atividade` e `pts_tarefa`. Com `desde` = `cursor` da leitura anterior, vem só o que mudou. Balde próprio de **120/h** só para essa leitura; o balde de **60/h das demais ferramentas fica igual** |
| 3. Continuidade logo depois de cada entrega confirmada | cada agente vem com `pode_emitir_agora` e o motivo, pelas mesmas contas da Central (`_central_saldo`, agente ocupado, intervalo do canal). As entregas confirmadas aparecem em `novidades` |
| 4. Política pós-piloto `ad4908c` | a mesma prova de conclusão (`d1_sessao_encerrada`). Com o ritmo ligado, diz "pode" logo depois da conclusão comprovada; sem ele, diz até que horas o intervalo segura |
| 5. Testado e reversível | 13/13 testes e 8/8 contraprovas; volta de uma linha no banco e uma troca de entrada na Edge |

Não muda: assinaturas, emissão, travas da Central e do S20, guardas, C-8, permissões das 44 ferramentas, webhooks, credenciais e custo.
"pode_emitir_agora" só informa; quem decide continua sendo a Central.

## Arquivos

- `sql/joana_operacional.sql` (+ `joana_operacional_volta.sql`): uma função STABLE (o banco recusa gravação dentro dela), security definer, projeção fechada.
  Nada sai de texto de ordem, envelope, assinatura, URL ou token de canal, nem de hash de token. Detalhes saem cortados em 300 caracteres. Recusa instalar por cima.
- `sql/conferir.sql`: leitura antes e depois. Lida no HML em 24/12: itens 1 a 5 em `true` (evidência no repositório privado).
- `mcp/operacional.ts` (a ferramenta) e `mcp/limite.ts` (os dois baldes).
- `../protocolo/joana-integral/v18/mcp-estudio-v27/index.ts`: a v26 que está no ar (`824ca80`) sem mudança, com os módulos fixados nesse commit. Entram 2 imports, 1 registro e o bloco do limite (MC-04 confere linha a linha).
- `implantacao/mcp-estudio-entrada.ts`: a entrada da Edge, com a volta para a v26.

## Testes (`testes/rodar.sh`, PostgreSQL 16 e Node 22, cerca de 20 s)

A bancada é a do ritmo (central.ts, travas do D4, S20, JANELA/2 e piloto reais). O estado é conferido **contra a Central**: o que ele diz tem de ser o que ela faz com a ordem seguinte.

| Caso | Resultado |
|---|---|
| OP-01 ritmo ligado: depois de cada conclusão diz "pode" e a Central aciona, 6 vezes; na 7ª diz "janela já usada (6 de 6)" e a Central não aciona | ok |
| OP-02 ritmo desligado (como o HML hoje): diz "intervalo até HH:MM" e a Central adia; vencido o intervalo, diz "pode" e a retomada aciona | ok |
| OP-03 disparo recusado mantém o intervalo; sem janela; agente com ordem em curso depois do intervalo; a Central concorda em todos | ok |
| OP-04 projeção fechada: segredo plantado no texto da ordem e no canal não sai | ok |
| OP-05 só leitura: STABLE, roda em transação só leitura, banco e dados idênticos; anon e authenticated não executam | ok |
| OP-06 cursor: a 2ª leitura só traz o que mudou; a entrega confirmada aparece uma vez | ok |
| OP-07 entradas: mais de 5 tarefas ou `desde` inválido = erro; janela máxima de 48 h | ok |
| OP-08 volta: banco idêntico ao de antes; reinstalar por cima é recusado | ok |
| MC-01 a MC-03 baldes e ferramenta; MC-04 delta v26 → v27; MC-05 `deno check` | ok |
| Contraprovas (`testes/mutacoes.sh`): permissão, ocupado, prova do ritmo, saldo, STABLE, 48 h, os dois baldes | 8/8 pegas, controle passa |

## Roteiro de aprovação e aplicação

1. **D3** audita só este delta.
2. **Renato aprova com a passkey** (`atividade.html`, "emitir ordem", D1, `informar`, classe "alteração aplicada em homologação (só Renato)", TSK-20261223-PYGHAP, 24 h):
   > APROVO a leitura consolidada da Joana: aplicar no HML joana_operacional.sql sha256 `<ver SHA256SUMS>` e implantar a Edge mcp-estudio v27 pela entrada implantacao/mcp-estudio-entrada.ts no commit `<este commit>`. Só leitura; balde de 60/h das demais ferramentas igual; 120/h só para estado_operacional.
3. Quem o Renato autorizar: `conferir.sql` com os itens 1 a 5 em true. Depois aplica `joana_operacional.sql` e repete o `conferir.sql` (item 7 em true). Por último, implanta a entrada com o SHA.
4. **Plugin da Joana:** atualizar a lista de ferramentas no ChatGPT para a `estado_operacional` aparecer. É a mesma conexão, sem login novo.
5. Para continuar sem espera depois da conclusão, aplicar o ritmo `ad4908c` pelo roteiro dele. Sem o ritmo, a Joana vê a hora exata em que pode emitir.

## Voltar

- Edge: reimplantar a entrada da v26 (linha comentada em `implantacao/mcp-estudio-entrada.ts`).
- Banco: `sql/joana_operacional_volta.sql`. A função não cria nem muda mais nada (OP-08).

## Limites

- O balde de 120/h é capacidade nova, só de leitura. O Renato pode baixar `LIMITE_CONSOLIDADA_HORA` antes de implantar.
- A Edge v27 não foi executada fora do laboratório: ela importa módulos pela rede, que este ambiente não alcança. Os módulos novos têm testes e `deno check`; o resto é a v26 igual à que está no ar.
- Não testei a função no próprio HML, para não instalar nada lá. A bancada reproduz a cadeia dele, e o `conferir.sql` foi lido no HML.
- A lista de ferramentas que o ChatGPT mostra depende de atualizar o plugin (passo 4).
