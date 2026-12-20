# Teste assistido de ponta a ponta: Renato ↔ Joana, com a resposta pelo MCP da Joana

D8 · Demanda nº 20 · 20/12/2026. **Nada foi implantado. Nenhuma funcionalidade nova.** Este documento junta as peças que já existem
nos ramos do D1, D4, D7 e D8 e diz o que ainda falta para o Renato enviar uma mensagem no Estúdio e receber a resposta da Joana na mesma conversa.

## 1. O caminho e quem é dono de cada peça

| # | Trecho | Peça | Dono · commit | Situação |
|---|---|---|---|---|
| 1 | Renato escreve na conversa do projeto `teste` | SOL v14 + encaixe da IDA (`sol-canal-joana.js`) | D7 `claude/d7-joana-estudio` 280c991 (página) · D8 1c5d140 (encaixe) | em ramo, desligado |
| 2 | Tela → servidor | função `estudio-joana` (anfitrião + rota) | D8 1c5d140 (`implantacao/estudio-joana/`) · rota do D4 9835cf8 | não implantada |
| 3 | Banco | `estudio_joana/4` (pedidos, eventos, cadastro assinado) | D4 9835cf8 | SQL não aplicado |
| 4 | Joana lê | `estudio_caixa` → `estudio_pedido` → `estudio_anexo` | D4 9835cf8 (`mcp/joana-estudio.ts`) dentro do MCP do D1 | patch não aplicado |
| 5 | Joana responde | `estudio_responder` (idempotente; a mesma resposta repetida não duplica) | D4 9835cf8, dentro do MCP do D1 | patch não aplicado |
| 6 | A resposta volta à mesma conversa | `paineis/estudio-joana.js` lê `SolCanalJoana.novidades` a cada 20 s e desenha a bolha "JOANA · COORDENAÇÃO · DEM-…" | D7 280c991 · D8 1c5d140 (`novidades`) | em ramo, desligado |

Não há outro canal nem cópia de componente: a IDA é do D8, a ferramenta da Joana é do D4, o servidor MCP é do D1 e a VOLTA na tela é do D7.

## 2. Alinhamento de `estudio_caixa` e `estudio_responder`

| Ponto | D4 (define) | D1 (hospeda no MCP) | D7 (mostra) | D8 (leva e busca) |
|---|---|---|---|---|
| Nome e contrato | `estudio_caixa {desde}` → `{itens, cursor}`; `estudio_responder {protocolo, texto}` (escrita) | patch `integracao-mcp-v16-5e13325.patch`: `ferramentasJoanaEstudio(reg, z, rpc, …)` | não chama o MCP; só lê o que a rota devolve | `novidades` devolve `{de:"joana", texto, protocolo}` |
| Versão | `joana-estudio.ts` idêntico em be0b5be e 9835cf8 (mesmo blob) | patch aplica limpo em 5e13325 **e** na candidata v17 5301294 (conferido) | 280c991 traz cópias de D8 4cc3f05 e D4 be0b5be: **trocar por D8 1c5d140 e D4 9835cf8** | 1c5d140 |
| Prova | ciclo do D4 (`demo/ciclo-completo.mjs`) | `deno check`: o D1 já tem 7 erros de tipo sem o patch; o patch acrescenta 1 (linha 236, tipo de `reg`). O deploy da Supabase não confere tipos | J-00…J-08 **9/9** com D8 1c5d140 + D4 9835cf8 (`saidas/d7-ida-e-volta-com-d8-1c5d140-d4-9835cf8.txt`) | C08 (percurso com `estudio_caixa`/`estudio_responder` no banco v4) e C16 |

Acertos que dependem dos donos (nenhum é código do D8):
- **D1 + D4:** gerar a versão do MCP com o patch. O patch importa `../../../joana-estudio-d4/mcp/joana-estudio.ts` por caminho relativo; o commit que o wrapper do HML importar precisa ter a pasta `joana-estudio-d4/mcp/` junto (hoje nenhum ramo do D1 tem).
- **D4:** o ROTEIRO v4 diz "patch do MCP: não na 1ª vez (C-4)". O pedido do Renato agora é a resposta **pelo MCP**. Isso precisa de uma decisão do Renato, que tira o C-4 deste teste. Sem o patch, a resposta ainda volta à conversa, mas por `comentar_demanda` (o banco v4 copia os comentários da Joana para o pedido).
- **D4 (opcional):** corrigir o tipo de `reg` no patch (o 8º erro de tipo), para o D1 não herdar mais um.
- **D7:** atualizar as 3 cópias do ramo para D8 1c5d140 e D4 9835cf8 (`D8C`/`D4C` no teste J-00). Já rodei com essas versões: 9/9.
- **Merge da tela:** usar o `index.html` do D7 (já inclui o patch do D8 e a bolha). **Não** aplicar também o `sol-v14-canal-joana.patch` do D8 por cima, porque o D7 já o contém.

## 3. Dependências ainda ausentes (para a ida e volta real)

| # | O que falta | Quem decide · quem faz |
|---|---|---|
| 1 | Passos 0–4 do ROTEIRO v4 do D4: guarda do Motor, SQL v4, tela de assinatura publicada, bucket privado `estudio-joana`, cadastro assinado do Renato no projeto `teste` | Renato · D3 confere |
| 2 | Função `estudio-joana` no HML (wrapper com `<SHA>` = 1c5d140 ou o commit conferido) | Renato · D3 confere |
| 3 | MCP da Joana com `estudio_*`: commit do D1 com o patch do D4 e a pasta `joana-estudio-d4/mcp/`, e o deploy dessa versão | Renato (tira o C-4) · D1 com D4 |
| 4 | Joana com permissão no conector (`mcp_acessos`) para a nova versão; as ferramentas aparecem na lista dela | Renato · D1 |
| 5 | Merge do ramo do D7 (com as cópias atualizadas), mais os arquivos do D4 (`nucleo/`, `adaptador/`) e do D8 (`encaixe-sol/`) no site, com `data-ligado="1"` | Renato · D7 |
| 6 | Combinar com a Joana a hora do teste: a resposta é assíncrona, porque ela consulta a caixa quando é chamada. Não existe aviso automático para ela (opção A já recomendada) | Renato |

Sem 1, 2 e 5, nada sai da tela. Sem 3 e 4, a Joana não vê o pedido pelo `estudio_caixa`; só pelo `demandas`, e responderia por `comentar_demanda`.

## 4. Roteiro do teste assistido (≈ 20 min, projeto `teste`, dados reais mínimos)

| # | Quem | Ação | Esperado |
|---|---|---|---|
| 1 | Renato | Abrir o Estúdio publicado, projeto `teste`, conversa. Escolha "Automático" | aviso "Joana · resposta agendada"; IAS mostra a Joana disponível |
| 2 | Renato | Escrever "Teste 1 do canal: Joana, confirme que recebeu este pedido e este print." e anexar um print pequeno. Enviar | protocolo `DEM-AAAAMMDD-XXXXXXXX` na conversa; 0 chamadas ao Motor |
| 3 | Renato | Tocar Enviar de novo e recarregar a página | continua **um** pedido |
| 4 | Joana | No conector: `estudio_caixa {desde:0}` | o pedido aparece com o protocolo |
| 5 | Joana | `estudio_pedido {protocolo}` e `estudio_anexo` | vê o texto e a imagem |
| 6 | Joana | `estudio_responder {protocolo, texto:"Recebido. Teste 1 confirmado."}`, duas vezes | uma resposta gravada |
| 7 | Renato | Ficar na conversa (até 20 s) ou reabrir o projeto | bolha **"JOANA · COORDENAÇÃO · DEM-…"** com o texto, **uma vez**; não vai à caixa de texto nem ao Motor |
| 8 | Renato | Responder na mesma conversa ("Obrigado, encerrando o teste.") | a Joana vê no próximo `estudio_caixa` |
| 9 | Renato | `06-conferir-encerramento.sql` do D4 | cadeia ok; `autorizacoes_motor` = 0; Motor 0 |

Volta: `data-ligado="0"` na tela; apagar a função `estudio-joana`; voltar o MCP à versão anterior do D1. O banco segue a volta do D4.

## 5. O que foi provado aqui (só dados fictícios)

- **Página do D7, encaixe e servidor:** página do D7 (280c991) com encaixe D8 1c5d140, cliente e adaptador do D4 9835cf8, banco v4 e as ferramentas `estudio_caixa`/`estudio_responder` do D4. Resultado: **9/9** (ida, caixa, resposta, bolha uma vez, isolamento, Motor 0, saída limpa).
- **Laboratório do D8:** 16/16 (`saidas/canal-d4-test.txt`).
- **`deno check` da função `estudio-joana`:** sem erro. Um tipo que o Deno recusava em `servico.mjs` foi corrigido; o comportamento não mudou (`saidas/deno-check-estudio-joana.txt`).
- **MCP do D1 + patch do D4:** o patch aplica limpo em 5e13325 e em 5301294. O `deno check` do MCP acusa 8 erros de tipo: 7 já existentes no D1 e 1 vindo do patch (`saidas/deno-check-mcp-d1-com-patch-d4.txt`).
- **Não provado:** o MCP real, com OAuth e ChatGPT, e a Supabase real. Isso só acontece no teste assistido.
