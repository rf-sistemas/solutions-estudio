# Correção dos três achados do D1 na v29 (D8, 25/12/2026)

**Situação: laboratório.** Nada aplicado, implantado, publicado ou ligado. O HML não foi lido nem alterado. Base: `8a95c8b` (v30), que contém a v29 `2229d99` e o pacote `901d284`.

Só esta pasta é nova. `identificacao-operacao/`, os índices v29 e v30, `limite.ts` e as pastas do D1 ficam iguais, byte a byte. Por isso a correção vem ao lado, e não por cima: a prova DL-01 do D1, que confere o pacote `901d284` intacto, continua passando.

## O que muda

| Achado do D1 | Antes | Agora |
|---|---|---|
| 1. Resposta da emissão perdida (OI-10, OI-04) | A nota para agente dizia `ordem: null` e "NÃO desperta" com a ordem gravada. `ordem_emitir` voltava só com `ordem_id` | A operação procura a ordem pelo número reservado e devolve a que existe, com `codigo`, estado e acionamento. O registro guarda a mesma verdade. Vale também se o banco gravar depois de a Edge desistir |
| 2. Alternância sem saída (OI-14) | `parecidas` omitia as já citadas; com duas, nunca terminava | `parecidas` traz a lista inteira, e tudo o que se pede para citar é mostrado. Um reenvio com `apos = ultima` e `distinta_de = parecidas` basta |
| 3. Ordem gravada sem acionamento (OI-04) | Ficava `pendente`, sem aviso | A MESMA ordem é acionada pela retomada segura que a Central já tem (`ordem_retomar_pendente`) |

Dois becos do mesmo tipo do achado 2, achados aqui e também fechados: a lista aceitava só 20 códigos de volta (agora 200), e `operacao_retomar` pedia `distinta_de` sem ter esse campo.

**O que é segurado não mudou.** A regra de quem passa e quem espera é a de `901d284`; mudou o que a resposta mostra.

## Como o achado 3 evita duplicidade

- Nunca emite outra: aciona pelo número reservado da operação.
- Só tenta se a Central não tem nenhum acionamento registrado para a ordem e ela está `pendente` e dentro da validade.
- Quem decide é a Central, com as travas de sempre: uma por agente e por ordem, janela, escopo, validade e intervalo. Recusa não vira impedimento; o motivo volta na resposta.
- Leitura não aciona. Acionam: a própria chamada em que a resposta se perdeu, `operacao_retomar` e o reenvio idêntico.
- **Acionamento registrado e resposta perdida** (`sem confirmação`): não se sabe se o canal recebeu, então não se repete daqui. A vigia da Central, que já existe, retoma uma vez.

## Provas

Edge inteira em Deno contra a Central real, na bancada do D1, em PostgreSQL 16 descartável e com chave fictícia.

| O quê | Resultado |
|---|---|
| CO-01 a CO-16 sobre a v30 com `validade.sql` | 16/16 |
| Os mesmos sobre a v29 | 16/16 |
| Contraprovas: uma parte da correção retirada por vez | 16/16 pegas |
| Regressão OI do D1 sobre a v30 corrigida | 12 iguais. OI-04, OI-10 e OI-14 deixam de passar, como esperado: elas afirmam os limites eliminados |
| Regressão VP do D1 (validade até 2 h depois da janela) | 6/6 |
| Regressão ID do D8 sobre o SQL corrigido | 14/14 (ID-14 não rodou: usa histórico que não vai para o repositório) |

    bash correcao-operacao/testes/rodar.sh              # CO; ORIGEM=v29 para a v29
    bash correcao-operacao/testes/contraprovas.sh
    bash correcao-operacao/testes/regressao.sh

## Integrar (D1)

1. Gerar a versão nova a partir da v30. É a troca de UM import:
   `node correcao-operacao/implantacao/encaixe.mjs protocolo/joana-integral/v18/mcp-estudio-v30/index.ts protocolo/joana-integral/v18/mcp-estudio-v31/index.ts --repo`
   Copiar o `limite.ts` da v30 e acertar cabeçalho e `VERSAO`. Fixar a entrada no commit novo.
2. Na cópia de MC-10 da versão nova, ler `correcao-operacao/mcp/operacao.ts`. Em OI-04, OI-10 e OI-14, trocar o esperado pelo de CO-02, CO-01 e CO-05.
3. `validade-pos-janela/sql/validade.sql` e `correcao.sql` não dependem um do outro.

## Instalar (só com auditoria do D3 e autorização do Renato)

1. `identificacao-operacao/sql/operacao.sql`, como no roteiro da v29.
2. `correcao-operacao/sql/conferir.sql`: itens 1 a 3 em `t`. Senão, parar.
3. `correcao-operacao/sql/correcao.sql`. Para sozinho se o texto não for o de `901d284` ou se já estiver aplicado. Conferir de novo: 1 a 6 em `t`.
4. Implantar a Edge nova. Se ela entrar antes do SQL, ou o contrário, nada duplica; só não há a correção completa (CO-15).

## Voltar

1. Reimplantar a Edge v30 ou v29. Isso basta.
2. Se quiser desfazer o banco: `correcao-operacao/sql/volta.sql`. As funções voltam ao texto exato de `901d284` e nenhum dado é apagado (CO-16).
3. Para tirar tudo, depois do passo 2: `identificacao-operacao/sql/volta.sql`.

## Limites que continuam

- Nota para agente cuja emissão falhou de verdade: a nota fica e a resposta diz que não desperta. Para despertar, usar `ordem_emitir`.
- `registrar_demanda`, `registrar_achado`, `propor_regra`, `comentar_demanda` e `memoria_*` não gravam e concluem juntas; retomar depois de queda pode duplicar (OI-11).
- Quem declara `distinta_de` para uma ordem que é a mesma, com outra finalidade, emite a segunda (OI-11). A comparação é do modelo.
- ChatGPT real e HML real não testados.
