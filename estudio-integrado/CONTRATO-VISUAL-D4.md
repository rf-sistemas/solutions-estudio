# Contrato visual com o D4: conversa com a Joana dentro do Estúdio

> **Atualização (integração do canal, G-8 do D5 @1dacd07):** o canal real é o do D4 @be0b5be, contrato `estudio.joana/2` 2.1.0 com o banco `estudio_joana/3`. O estado `ao_vivo` saiu (o canal é sempre `assincrono` ou `indisponivel`), `ligarTrabalho` entrou no contrato e a situação de cada pedido segue a tabela `SITUACAO_D4` de `canal-joana.js`. O “aprovado” da revisão aparece como informação (D3 @966e5eb). Integração em `canal-d4/LEIA-ME.md`. As linhas sobre `ao_vivo` abaixo ficam só como histórico.
>
> **Atualização (aprovação visual):** o D4 publicou o contrato do canal, `estudio.joana/1` (c047563), que prevalece. As diferenças e as adaptações estão em `COMPATIBILIDADE-V11-D6-D4.md` §3. Este documento fica como a camada de tela.

Demanda nº 20, 2ª missão (D8). Versão do contrato: **`sol.canal-joana/1`**. Implementação de referência: `canal-joana.js`.

O D4 é o responsável pela comunicação com a Joana (porta `joana_mcp`, disparador, pareceres). **Este documento não implementa essa comunicação** e não copia nada do D4. Ele fixa só o que a TELA precisa receber e mostrar, para o D4 ligar o adaptador dele no lugar do simulado sem mudar a tela.

## 1. O que a tela chama (adaptador do D4, tudo devolve Promise)

| Função | Entrada | Saída |
|---|---|---|
| `estado()` | — | `"ao_vivo"`, `"assincrono"` ou `"indisponivel"` |
| `enviar(m)` | `{ projeto, pessoa, texto, anexos[], chave }` | `{ protocolo, recebida_em }` |
| `novidades(q)` | `{ projeto, pessoa, desde }` | `[{ id, de: "joana", texto, em, protocolo?, responde?, sugestao? }]` |

- `chave` é a chave de idempotência da fila de saída do aparelho (`[A-Za-z0-9_-]{8,80}`). **A mesma chave nunca gera duas mensagens**, mesmo se chegar duas vezes depois de uma queda de internet.
- `anexos[]`: `{ nome, tipo, tamanho, sha256, print? }`. O conteúdo não passa pelo canal: vai para o armazenamento do projeto, endereçado pelo SHA-256 (64 hex). Tipos aceitos: png, jpeg, webp, gif, pdf, texto. Máximo de 25 MB por arquivo e 10 por mensagem.
- `sugestao` (opcional): `{ titulo, descricao, criterios[] }`. A tela mostra o botão **Transformar em demanda**. O identificador da demanda é derivado da sugestão, então clicar duas vezes não cria duas demandas.
- `protocolo` da mensagem é da Joana (ex.: `JOA-…`). O protocolo da **demanda** (`AGD-20261221-0001`) é do núcleo do Estúdio, não do canal.

## 2. O que a tela mostra

| Estado do canal | Selo | Comportamento |
|---|---|---|
| `ao_vivo` | verde, "Joana ao vivo" | a resposta aparece na conversa em instantes |
| `assincrono` | azul, "Joana · resposta agendada" | a mensagem recebe protocolo e a resposta vem na próxima rodada |
| `indisponivel` | amarelo, "Joana indisponível" | a mensagem fica guardada no aparelho e segue quando o canal voltar |
| `simulado` | neutro, "Joana simulada" | só no ambiente isolado; nunca devolvido pelo adaptador real |

Situação de cada mensagem da pessoa: **na fila de saída**, **recebida pela Joana** ou **respondida**.

## 3. Regras que o adaptador do D4 deve manter

1. A Joana **não emite ordem e não aprova** pela tela. Ordem e aprovação são do Renato, com passkey.
2. A tela **não guarda credencial**. O adaptador usa a sessão da pessoa e a porta que o D4 já definiu.
3. A pessoa só fala com a Joana sobre projetos em que tem papel. O núcleo recusa com 403 antes do canal.
4. Nenhuma publicação pode ser disparada pelo canal.
5. Texto vindo da Joana é mostrado sempre escapado, sem HTML (teste E08).

## 4. Onde o adaptador entra

Em `servidor-simulado.js`, a função `simJoana` faz hoje o papel do D4 (`CanalJoana.JoanaSimulada.responder`). Na integração, `enviar` e `novidades` do adaptador do D4 substituem essa função; a tela (`estudio-integrado.js`) e a fila de saída (`cliente-estudio.js`) não mudam.

Pendente de decisão do Renato (já registrada na 1ª missão): o modo do canal, **A** (assíncrono pelo MCP existente, recomendado), **B** (API paga) ou **C** (rotina agendada).
