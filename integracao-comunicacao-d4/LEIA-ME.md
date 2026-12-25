# Integração final da comunicação Solutions ⇄ Joana (D4, 25/12/2026)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado, e nada gerou despesa. O HML não foi consultado.

As quatro peças funcionam juntas, **com dois ajustes pequenos** desta pasta. As peças aprovadas não foram alteradas: são lidas do git pelo commit.

| Peça | Commit | Dono |
|---|---|---|
| Comunicação contínua | `f7c38a9` | D4 |
| Resposta vinculada (mcp-estudio v28) | `167d0592` | D1 |
| Coordenação, com dia inteiro e trava de versões (com P-1 `96d00c1`, ritmo `ad4908c`, conjunto `2b9e43f`) | `95f4e26` | D4 |
| Despertar v0.3.1 | `22f6d1d` | D1 |

Não há conflito de arquivos entre elas, e a ordem de instalação entre comunicação e coordenação não muda o banco (V-01).

## Consolidação com a 95f4e26

A validação original (`43364dd`) usou a coordenação `3e2fb8c`. Este ramo junta a `95f4e26`, sem conflito e sem mudar nenhum arquivo dela.

- **Por que as evidências continuam valendo:** com tudo instalado, a única função que fica diferente no banco é `pts_hml.d4_ac_janela`, a do dia inteiro (C-06). A trava de versões só age na hora de instalar.
- **Os dois ajustes não mudaram um byte nessa consolidação.** O da comunicação mudou depois, só pelo CN-1. Entram, voltam e convivem com a trava de versões (C-07 a C-13).
- **Verificado por `consolidado.sh`, já com a correção CN-1:** 22/22 verificações do roteiro, dos hashes e da chave, e 11/11 casos de comportamento. Saída em `evidencias/saida-consolidado.txt`.
- **`rodar.sh` foi executado de novo uma vez**, porque o ajuste mudou: `evidencias/saida-testes.txt`.

| Arquivo | Para quê |
|---|---|
| `ROTEIRO-CONJUNTO.txt` | Os 19 passos, ida e volta, com o commit de cada arquivo. O teste executa este arquivo |
| `HASHES-CONJUNTO.txt` | SHA-256 de cada arquivo do roteiro. Dos 21 arquivos da lista do D3 para a `3e2fb8c`, mudam 2: `d4_acionamento.sql` e `d4_coordenacao.sql` |
| `sql/conferir_conjunto.sql` | Só leitura, depois de instalar: confere 112 funções no banco e a chave da passkey |

## Correção CN-1 e conferência da passkey (sobre a `6d0d6c9`)

Achados do D3 no parecer `solutions-tests@ac537f9`. Falta a auditoria focal dele.

- **CN-1:** a correção que o Renato pede na comparação visual é gravada com autor `servidor`, e o ajuste do IC-1 só avisava o autor `solicitante`. A Joana não era avisada, a avulsa encerrava o pedido e os avisos da coordenação ficavam presos.
  Agora vale "autor diferente de `revisor`", nos quatro lugares de `ajuste_comunicacao.sql` e nos quatro da volta (commit `2c09a00`). Prova: IC-22, IC-23 e IC-24, que falham com o ajuste antigo.
- **RT-A:** `sql/conferir_conjunto.sql` ganhou a linha do passo 13. Ela recalcula a impressão a partir da chave que está no banco e a compara com `custodia/renato-passkey.json` da `95f4e26`. Acusa chave ausente, outra chave e impressão adulterada (C-17 a C-20).
- **Roteiro:** mudaram o commit do passo 03 e dois comentários. O passo 15, com a volta do C-8, está como aprovado.
- **Banco que já tenha o ajuste antigo:** aplicar a volta da `43364dd` e depois o passo 03. O novo por cima do antigo é recusado e nada muda (C-21, C-22). Pelos relatos, nenhum HML tem o antigo.
- O texto da recusa da avulsa ainda diz "mensagem do solicitante", também quando o pedido veio da comparação visual. Os números que ele informa estão certos.

## Defeitos que só aparecem com as peças juntas

| | O que acontecia | Ajuste | Prova |
|---|---|---|---|
| **IC-1** | O parecer CORRIGIR do D3 era anunciado à Joana como se fosse mensagem do solicitante, além do aviso normal do D1 | A comunicação contínua avisa tudo o que espera resposta, menos o que veio do revisor | IC-09, IC-22, IC-24 |
| **IC-2** | A Joana, ao saber de uma entrega, escrevia uma mensagem "avulsa" e isso **encerrava sem resposta** a pergunta do Renato que ainda esperava | A avulsa é recusada enquanto houver pergunta aberta e informa os números para responder uma a uma | IC-10, IC-18, IC-23 |
| **IC-3** | O Renato escrevia no instante em que a coordenação publicava um aviso: impasse no banco, e a tela podia receber erro 503 | A coordenação usa a mesma trava, na mesma ordem, que a mensagem que chega | IC-13, IC-17 |

- `sql/ajuste_comunicacao.sql` corrige IC-1 e IC-2. Muda `prova_eventos_canal` e um trecho de `estudio_joana('responder')`, ambos do D4.
- `sql/ajuste_coordenacao.sql` corrige IC-3. Muda uma linha de `pts_d4_coordenacao`, do D4.
- O IC-2 já existe no canal v5.5 sem as outras peças; a v28 é que dá à Joana o parâmetro `avulsa`. A regra nova é a que a própria ferramenta descreve.

## O que foi comprovado

| Pedido da ordem | Casos |
|---|---|
| Mensagens | IC-01, 02, 09, 14, 16 |
| Respostas individuais | IC-01 a 05, 08, 10, 16 |
| Recuperação de falhas | IC-03 a 07, 11, 12, 19 (o banco é derrubado de verdade no meio) |
| Retomada sem duplicidade | IC-04, 05, 11 a 13, 15, 19, 20 |

Resultado: **24/24 casos**, **10/10 verificações de instalação e volta**, **13/13 defeitos plantados pegos**. Sem os ajustes falham IC-09, 10, 13, 17, 18, 23 e 24. Medido com a correção CN-1 e a coordenação `95f4e26`.
As suítes de cada peça não foram repetidas, como a ordem pede. Saída em `evidencias/saida-testes.txt`.

**Reais:** todo o SQL, o núcleo da borda de eventos, a Edge v28 inteira em Deno, a rota da tela e o coordenador.
**Simulados:** ChatGPT, pg_net, Supabase (login, REST e registro de uso), agentes, D3 e a passagem do tempo.

Rodar: `DENO=caminho bash integracao-comunicacao-d4/testes/consolidado.sh` (1 min, compatibilidade) ou `rodar.sh` (4 min, tudo).

## Instalar (só com auditoria do D3 e autorização do Renato)

Seguir `ROTEIRO-CONJUNTO.txt`, de cima para baixo: v0.3.1 → comunicação e o ajuste dela → P-1 → ritmo → conjunto → acionamento e coordenação → ajuste dela → `joana_operacional` do D1 → Edge v28. Tudo entra desligado.

- A comunicação (01 a 03) também pode vir depois da coordenação (C-04).
- **Acionamento e coordenação têm de ser do mesmo commit.** Misturados com versão anterior ao R1-A, são recusados e nada muda.
- **Atualizar uma coordenação antiga:** da `3e2fb8c`, reaplicar os passos 07, 12 e 18 (C-09). De versão anterior ao R1-A, voltar 18 e 12 e instalar de 07 e 12 em diante (C-12). Pelos relatos, não há coordenação no HML.
- Reaplicar `d4_coordenacao.sql` desfaz o ajuste do passo 18, e reaplicar `d4_joana_estudio.sql` desfaz o do passo 03: aplicar o ajuste de novo em seguida (C-08, V-10).
- Depois de instalar: `sql/conferir_conjunto.sql` com todas as linhas `t`, conferindo a impressão da passkey com a registrada pelo Renato, e a linha 13 de `coordenacao-d4/sql/conferir-antes.sql` em `true`.

## Voltar (testado)

- **Parar na hora:** `select public.prova_eventos_canal('desligar');`. O v0.2 assume os avisos.
- **Desinstalar:** desligar, voltar a Edge e seguir a terceira coluna do roteiro, de baixo para cima. O banco fica idêntico ao HML relatado (C-05). Dá para parar entre dois passos.
- Mensagens, respostas e avisos já gravados ficam, também no meio de uma conversa (IC-20).
- A Edge v28 volta pela entrada da v26 ou da v27, com a ressalva do D1: essas versões não respondem sobre o canal v5.5.

## Limites

- Falta medir no HML se o ChatGPT renova sozinho a assinatura (no máximo 24 h) com o Renato desconectado. Se não renovar, as mensagens esperam na caixa e saem na volta.
- Resposta **sem** `responde_a` segue a regra antiga: encerra tudo o que chegou até ela. Para resposta individual, a Joana precisa usar o número que vem no aviso.
- Se o aviso for entregue e a confirmação da entrega se perder, o ChatGPT recebe o mesmo aviso de novo, com o mesmo identificador; a resposta continua única (IC-05).
- `conferir_conjunto.sql` compara com o laboratório. Uma linha `f` no HML pede comparação antes de ligar; não prova defeito.
- O HML é PostgreSQL 17 segundo o D7; aqui foi o 16. O estado do HML usado é o relatado pelo D1.
