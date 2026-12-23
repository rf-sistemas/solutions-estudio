# PIL-04 — recebimento mais rápido pelo D1

- **Ordem:** ORD-20261223-3E788BXB · **tarefa:** TSK-20261223-8NDNV4 · **base:** main 3a314c8
- **Estado:** protótipo de laboratório, desligado por padrão. Nada foi implantado, ativado ou configurado.

## Resultado
- **Hoje (medido):** mediana de **206 s** entre a emissão e `recebida`, em 6 ordens reais de 23/12 (171 a 255 s).
- **Com este delta (projeção):** cerca de **63 s** (60 a 76 s). Ainda não foi medido no GitHub.
- **Meta de 15 s: não é atingível neste caminho.** Só o início da sessão, até o primeiro pedido, leva 20 a 30 s (mediana de 22,5 s).
  Nem um canal direto chegaria lá: a projeção é de 23 a 33 s.

## Onde o tempo vai hoje
Segundos, medianas das 6 ordens. Detalhe por ordem em `medicao/tempos-reais.json`.

| Parcela | Mediana | Mín.–máx. | Com o delta |
|---|---|---|---|
| Emissão → primeiro pedido da sessão (`/fire`, início do Claude, clone, prontidão) | 22,5 | 20–30 | igual |
| Ciclo 1: `chave_pedido` | 37 | 35–49 | vira o ciclo único |
| Pausa da sessão | 7,5 | 3–9 | some |
| Ciclo 2: `ordens` | 49 | 38–62 | some |
| Leitura e verificação pela sessão | 29,5 | 24–59 | passa para depois de `recebida` |
| Ciclo 3: envio da fase → processamento | 58 | 41–75 | some |
| **Total** | **206** | 171–255 | **≈ 63 (projeção)** |

Dentro de um ciclo (18 ciclos): push → sinal 4 s; sinal → ponte 14 s; ponte → processamento 21,5 s; processamento → resposta 2 s.

O instante exato do `/fire` e o do início do Claude não são visíveis para o D1, por isso ficam somados na primeira linha.
`recebida` é a hora em que a ponte começa a processar o pedido; a hora oficial é a da Central, até alguns segundos depois.

## O que muda
Um único pedido assinado, `receber`, substitui os três ciclos. No código fixo do main, a ponte:
1. lê as ordens;
2. confere cada uma com `custodia/ordens-core.mjs` e as chaves do main;
3. só então grava `recebida` e `sessao_iniciada`;
4. devolve, cifradas, a ordem e a chave dos pedidos.

A sessão confere a ordem de novo com o próprio checkout antes de registrar `execucao`.

| Arquivo | Mudança |
|---|---|
| `ponte/v2/receber-core.mjs` | novo: regras de recepção e conferência local |
| `ponte/v2/receber.sh` | novo: prontidão, pedido, espera e conferência num comando só |
| `ponte/v2/executar.mjs` | ação `receber`; a leitura das chaves virou função comum com `ordens` |
| `ponte/v2/agente.mjs` | comandos `receber` e `abrir-recepcao` |
| `etapa-a/` | texto proposto para a rotina (o arquivo em vigor não mudou) |
| `etapa-b/` | proposta futura para o workflow, **não testada** |

## Proteções
- **Desligado por padrão:** só funciona se a identidade tiver `"recepcao_rapida": true`. Nenhuma tem.
- **Verificação antes de `recebida`:** assinatura, validade, delegação, destino e código do banco igual ao código assinado.
- **Sem repetição:** ordem já recebida não é regravada. Isso importa porque a Central (v5.10) aceita `recebida` repetida e o estado voltaria.
- **Replay:** valem o livro de pedidos e os 30 minutos. Se o livro se perder, o estado da ordem impede a segunda gravação.
- **Na dúvida, nada é gravado:** sem ordem válida, ou com mais de uma nova sem o código do aviso.
- **Pedido em claro:** é o primeiro da sessão, como o `chave_pedido`. Só aceita sessão e um resumo do código; qualquer outro campo é recusado.
- **Resposta forjada:** a conferência local não usa o que a resposta afirma. Hoje a rotina confia no `pode_executar` que vem nela.

## Ponto para o D3 decidir
`recebida` passa a ser gravada pela ponte, a pedido assinado da sessão, **antes** de a sessão ler a ordem. A verificação é independente do banco,
mas roda no GitHub, não na sessão. O detalhe da fase diz isso. Se o D3 exigir a leitura na sessão antes de `recebida`, são necessários dois ciclos,
e o ganho cai (estimativa de cerca de 110 s, não modelada em `projetar.mjs`).

## Canais diretos avaliados
| Opção | Situação |
|---|---|
| HTTPS da sessão para a `pts-hml` | bloqueado: o proxy deste ambiente recusou o host (403). Exige mudar a rede do ambiente e dar credencial da Central à sessão |
| Canal Ed25519 do D3 (`D3-CHAVE/1`) | não reutilizável: o código fixa `d3-hml` e `desenvolvedor-3`. Usá-lo para o D1 quebraria a separação |
| Chave do D2 (`custodia/agentes`) | é a identidade do D2; não se aplica |
| MCP do Estúdio | a rotina do D1 não tem conectores, por regra |
| Chave Ed25519 `dev1-rotina` | **reutilizada**, na ponte, que já a homologou |

## Próximos ganhos, se autorizados
- **Etapa B** (disparo direto do workflow, sem o sinal): projeção de cerca de 49 s. Supõe 4 s de disparo e que a sessão possa disparar; nada disso foi testado.
- **Canal direto próprio do D1:** projeção de cerca de 26 s. Depende de rede, credencial e auditoria.

## Testes
| Verificação | Resultado |
|---|---|
| `node --test testes/receber.test.mjs` | 23 de 23 |
| `node testes/mutacoes.mjs` (retira uma defesa por vez) | 18 de 18 pegas; controle sem mutação passa |
| `node testes/ponta-a-ponta.mjs` (git real local, Central fictícia) | passou; o custo próprio até `recebida` fica abaixo de 1 s |

Os testes usam o executor e o agente reais do ramo, com chaves, ordens e Central fictícias. O comportamento do GitHub não é simulado.

## Ensaio real (exige autorização específica)
1. Auditoria do D3 e mesclagem pelo Renato, ainda desligado. Conferir que uma ordem comum segue pelo fluxo antigo.
2. Renato acrescenta `"recepcao_rapida": true` em `ponte/v2/chaves/dev1-rotina.json` e aplica o texto de `etapa-a/`.
3. Joana emite uma ordem `informar`. **Aprova se:** um só pedido até `recebida`; `recebida` antes de `sessao_iniciada` e `execucao`, uma vez cada; tempo de até 80 s.
4. Repetir em pelo menos 3 ordens e recalcular com `medicao/medir.mjs`.
5. **Contraprova:** depois da conclusão, um novo `receber` não grava nada.
6. **Parar e reverter se:** houver fase duplicada, fase sem ordem válida, ou saída 2 em qualquer ordem.

## Reversão
- **Imediata:** remover `recepcao_rapida` da identidade e restaurar o texto da rotina. O fluxo antigo continua inteiro.
- **Completa:** reverter o commit. Não há banco, função nem segredo a desfazer.

## Limitações
1. Seis ordens de um só dia: a mediana é indicativa.
2. A projeção supõe que o primeiro ciclo continue com a duração de hoje. Fila do GitHub pode aumentá-la.
3. Se a ponte gravar `recebida` e a resposta se perder, a ordem fica `recebida` sem execução. A sessão relata e não executa; a retomada fica com a Central.
4. O D1 leu o SQL da Central no repositório (v5.10), não o que está no HML.
