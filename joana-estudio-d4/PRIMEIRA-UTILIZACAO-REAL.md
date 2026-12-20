# Limitações reais, dependências e o que falta para a primeira utilização real (itens 2 e 8)

## 1. Limitações reais do caminho assíncrono pelo MCP

| # | Limitação | Efeito | Mitigação nesta entrega / fora dela |
|---|---|---|---|
| L1 | A Joana só age quando a sessão dela (ChatGPT) roda; ninguém a desperta | o tempo de resposta não tem garantia | `estudio_caixa` com cursor reduz o trabalho de cada sessão; despertar depende do disparador da v16 (não aplicado) ou do Renato abrir a Joana |
| L2 | `pts_criar_tarefa` só aceita os projetos `teste`, `sol` e `iap` | pedido de outro projeto conversa com a Joana mas **não chega ao Maestro** | decisão do Renato (e repositórios de cliente seguem proibidos nesta fase) |
| L3 | A ordem precisa de janela JANELA/2 aberta pelo Renato, login PRÓPRIO da Joana e `JOANA_ORD_CHAVE` | sem isso, o pedido fica `encaminhado` | nenhuma: é a regra do Maestro e não foi tocada |
| L4 | Hoje só operadores (o Renato) entram no Estúdio | funcionários não têm login próprio | a função já respeita `projeto_membros` quando o D7 a criar (teste B15) |
| L5 | `comentar_demanda` e `registrar_demanda` não são idempotentes | resposta repetida pelo ChatGPT aparece duas vezes | `estudio_responder` (idem derivado do texto) — patch opcional do MCP |
| L6 | O retorno lê o Maestro **quando alguém consulta** (sem empurrar) | a tela precisa consultar de tempos em tempos | `desde=seq`; sugestão 15 s, como a SOL v10 |
| L7 | A entrega do Maestro é o texto da fase `conclusao`; não tem ramo/commit estruturados como a SOL v10 | a tela mostra o texto; o D6 não recebe imagem | entrega estruturada fica para o D1/D8; o `commit` do D3 já vem estruturado |
| L8 | Anexos do Estúdio estão presos ao pedido do Motor | o canal Joana não leva anexo | armazenamento por demanda (D8, D-1/D-4) |
| L9 | O texto da Joana e o detalhe de impedimento escrito pelo agente aparecem como estão para o solicitante | algo interno pode vazar se for escrito ali | a projeção esconde texto de ordem, selo e sessão; o que a Joana e os agentes escrevem continua sob a regra "não escrever dado de paciente/segredo" |
| L10 | A autorização do Motor confia no servidor que conferiu a passkey | sem a rota do Renato, não há como autorizar | a conferência usa o `custodia.ts` que já existe; a tela/rota do Renato é do D8 |

## 2. Dependências

| Dependência | De quem | Situação |
|---|---|---|
| Parecer do D3 sobre este ramo | D3 | não pedido ainda |
| Aplicar `sql/d4_joana_estudio.sql` no HML | Renato | **não aplicado** |
| Ligar a rota `rota/estudio-joana.ts` numa função do Estúdio e implantar | D8 integra · Renato implanta | **não implantado** |
| Tela: usar `cliente-estudio.mjs`, ligar a opção Joana, "Automático" → Joana | D8 | não feito (fora do escopo) |
| Guarda do Motor (`motor/estudio-motor-guarda.patch`) e a tela mandar `autorizacao_motor` ou `protocolo` | Renato decide · D1/D8 | **não aplicado**; aplica sobre a ec0bc55 |
| Ferramentas da Joana (`mcp/integracao-mcp.patch`) | Renato decide | opcional; **não aplicado** |
| `pts_hml_joana_v2.sql` no `ORDEM.txt` | D1 | o repositório está atrasado em relação ao MCP |
| Membros por projeto e logins individuais | D7 / Renato (I-4) | não existe ainda |

## 3. Primeira utilização real — roteiro mínimo (sem login novo, sem custo)

1. Renato escolhe o caminho A (I-3 do D8) e pede o parecer do D3 sobre `claude/d4-joana-estudio-maestro`.
2. Renato aplica `sql/d4_joana_estudio.sql` no HML (volta: `sql/d4_joana_estudio_volta.sql`).
3. D8 liga a rota e o cliente na tela; Renato implanta a função.
4. **O próprio Renato** é o solicitante (já tem login), projeto `teste`, um pedido pequeno. Conferir: protocolo `DEM-…` na tela; recarregar e tocar duas vezes não cria outro.
5. A Joana, na sessão seguinte, vê o pedido em `demandas` (origem `estudio`), responde com `comentar_demanda` e encaminha com `pts_criar_tarefa(demanda=N)`; com a janela aberta pelo Renato, `ordem_emitir` ao D1.
6. A tela mostra andamento, impedimento ou entrega. Renato pede uma correção pela tela; a Joana vê e emite nova ordem.
7. Conferir que nenhum `pedidos` do Motor foi criado nesse período (`select count(*) from pedidos where criado_em > <início>` = 0) e que `estudio_joana('conferir_cadeia')` dá `ok:true`.

Nada disso foi feito: sem implantação, sem alteração real, sem credencial nova, sem despesa.
