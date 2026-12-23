# Versão candidata única para homologação: Joana consolidada + PR 20

D1, 22/12/2026. Ramo `claude/d1-joana-candidata`, a partir da entrega `ad7a2e3`.

- Sem merge, sem implantação, sem banco compartilhado e sem despesa.
- O roteiro de implantação e a reversão são os de `ROTEIRO-HOMOLOGACAO.md` e `REVERSAO.md`. No passo 5 (tela), entram também os 3 arquivos novos do PR 20 em `paineis/`.

## 1. O ZIP comparado com C-8 a C-12: **impedido**

Não houve anexo nesta mensagem: a pasta de anexos só tem 5 imagens antigas, de 15/12 e 19/12. Procurei também nos ramos dos dois repositórios, no Drive e no Gmail, e não há nenhum Joana-Solutions.zip.

A comparação fica pendente até o arquivo ser enviado. As correções C-8 a C-12 estão isoladas por arquivo em `origem-dos-arquivos/*.patch` e `PROPOSTA-AOS-DONOS.patch`, então a comparação é direta quando ele chegar.

## 2. PR 20 do D7 (`252be8e`) integrado

O merge foi feito no ramo (`d12e61f`). O único conflito foi em `index.html`.

## 4. Sobreposições no index.html (resolvidas)

| Trecho | PR 20 | Consolidação D1 | Resultado |
|---|---|---|---|
| `enviarJoana()` | reescrito: `b.textoEnviado`, `proj` fixo, `EstudioCaixa.enviado`, bolha só na conversa certa, `btEnv` protegido | C-12: campo de texto protegido | **versão do PR 20**, com a C-12 no caminho sem a caixa nova |
| `novaConversa()` | fecha também os protocolos que o D5 e o histórico acompanham | C-11: o encaixe esquece as mensagens já entregues | **as duas coisas** |

## 3. Funções preservadas (validação no banco real, ponta a ponta)

| Cenário | Resultado |
|---|---|
| C-01 consecutivas · C-02 fora de ordem (respostas individuais) | ok |
| C-03 reenvio do mesmo anexo · C-04 imagem sem texto (anexos) | ok |
| C-05 nova conversa com texto e anexo idênticos | ok |
| C-06 confirmação real de entrega e trechos (rascunhos da função → "digitando") | ok |
| C-07 indicador de recebimento manual · C-08 bloqueio após a revogação | ok |
| C-09 velocidade: toque → resposta inteira na tela 2,7 / 3,3 / 3,9 s (medição do D7: 2,1 / 3,3 / 3,5 s) | ok |
| **C-11 histórico (PR 20):** recarregar duas vezes traz as mensagens e as respostas desta conversa, na ordem, sem repetir, com o anexo; "+ Nova" não traz a anterior | ok |
| **C-12 caixa retrátil e rascunho (PR 20):** texto e anexo sobrevivem a ocultar e mostrar; o rascunho volta ao recarregar; o envio esvazia a caixa | ok |
| C-10 fechamento: 22 execuções da função, 22 feitas, nenhuma duplicada, nenhuma sem resposta | ok |

**Total: 12/12.**

**Suítes do PR 20 e do PR 19 sobre a candidata:**
- histórico e caixa 16/16;
- nova conversa 4/4;
- conversa limpa 6/6;
- D5 integrado 2/2;
- prévia 7/7.

**Não repetido** (nada mudou nesses arquivos desde `ad7a2e3`): suíte do D4 (175/86/86) e integral v1.5 (66/66).

## 5. S-05 e J-00

**S-05 (painel do D6, "rota fora do ar")**
- **Causa:** o teste envia e já abre o painel. Se o envio terminasse depois da troca de tela, `enviarJoana()` mexia no campo de texto, que já não existia ("Cannot set properties of null (setting 'value')").
- **Por que aparecia:** o cliente v5 do D4 deixou o envio um pouco mais lento, então a corrida passou a acontecer.
- **Histórico de falhas:** 0 de 5 na main; 2 de 4 na integração sem correções; 1 de 5 com a C-12.
- **Como fechou:** o PR 20 reescreve o fim do envio (caixa por projeto, `btEnv` protegido, bolha só na conversa certa) e mantém a C-12.
- **Resultado na candidata:** 57/57 em **10 de 10** rodadas completas, com os grupos em paralelo.

**J-00 (ida e volta do D7)**
- **Por que caía:** a regra era "byte a byte igual ao dono", e a candidata tem dois desvios **intencionais**: o D4 base passou de v4 `9835cf8` para v5.5 C-3c `1b25853`, e há as propostas C-8, C-10 e C-11.
- **Regra nova:** o arquivo tem de ser o blob do dono **mais exatamente** o patch registrado em `origem-dos-arquivos/`.
- **Prova:** uma linha a mais no adaptador faz o J-00 falhar; sem ela, ele passa.
- **Resultado:** ida e volta sobre o canal v4 de hoje **21/21**.

## Impedimentos objetivos

1. **ZIP não recebido:** o item 1 fica sem comparação.
2. **Propostas aos donos:** C-8, C-9 e C-10 são para o D4; C-11 é para o D8 e o D7; C-12 é para o D7. Os donos precisam aceitá-las, senão a próxima atualização deles sobrescreve as correções.
3. **Implantação:** o roteiro tem 5 passos (D4 → SQL v1.5 → função → rota → tela). Depende de autorização expressa do Renato e do login MCP da Joana estar ativo antes do D4 v5.5.
