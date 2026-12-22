# Evolução do Registro: operação de cada agente (D7, 22/12/2026)

Pedido do Renato pela Joana em 22/12/2026: especialidades individuais de D1 a D8, horários configuráveis, disponibilidade e impedimentos,
tipos de ordem permitidos, limites de acionamento, ramos compatíveis com o distribuidor do D1, cadastro da IA própria com os canais,
separação entre execução, revisão e auditoria, validação com as entregas do D1, D2 e D4 sem alterar os arquivos deles e uma prévia visual.
Agentes e canais reais continuam desligados. Sem merge, implantação ou despesa. O PR nº 20 não foi tocado.

Ramo `claude/d7-registro-evolucao`, base `6e2cadf` (entrega 5). O formato continua REGISTRO-AGENTES/2: os campos novos entram como
bloco `operacao` (exigido pelo `escopo.exigir_operacao`), `natureza` e dois limites novos.

## O que entrou

| Pedido | Onde | Regra |
|---|---|---|
| Especialidades | `operacao.especialidades` {principal, outras, fonte}; vocabulário em `escopo.especialidades` | Termos da proposta do D1 (`cenarios.mjs`, 040253f). `gerar especialidades` devolve o `rt.especialidades` do distribuidor. |
| Horários | `operacao.horarios` {fuso, janelas[{dias, de, ate}], excecoes[{data, motivo}], fonte} | Mesma semântica da janela individual do D4: dias ISO (1 = segunda), `ate` < `de` atravessa a meia-noite. Exceção fecha o dia. |
| Disponibilidade | `operacao.disponibilidade` {estado, desde, motivo, fonte} | `desconhecido` nunca vira permissão. |
| Impedimentos | `operacao.impedimentos[]` {id, tipo, desde, ate, motivo, tipos_ordem?, areas?} | Vale entre `desde` e `ate` (null = até decisão), para todos os tipos ou só os listados. |
| Tipos de ordem | `ordens.tipos` e `ordens.previstos` (já existiam) | Agora presos à função (abaixo). |
| Limites de acionamento | `limites.max_simultaneas` (1 a 3) e `limites.intervalo_min` (0 a 240), além de `teto_24h` e `max_janela` | `conferirLimites(a, uso)`. Aumentar simultâneas ou reduzir intervalo é ampliação. |
| Ramos | `operacao.ramos` {trabalho, entrega, repositorios_entrega} | `trabalho` só o que o alcance já dá. `entrega` = `entrega/{ordem}` (D1) ou ramo do próprio agente terminado em `{ordem}` (D4). `compatibilidadeRamo` diz se passa no E-6 do D1 e na regra do D4. |
| IA própria | `agentes/ia-propria.json`, `natureza: "sistema"`, `escopo.sistemas` | Proposta, bloqueada, canais `webhook-ia-propria` e `api-pts-iap` desconfigurados. Saiu de `agentes_hml_excluidos`. |
| Separação | `operacao.funcao` = função do papel; `TIPOS_DA_FUNCAO`; `conferirSeparacao` | executor e infraestrutura executam, revisor revisa, auditor audita; cada função recebe só o seu tipo (+ informar e parar). Proposto com tipo de outra função é recusado; tipo novo fora da função é recusado na comparação; legado de agente já ativo vira aviso. |

`avaliarAcionamento(a, janela, agora)`: com o terceiro argumento, horário, disponibilidade e impedimentos entram na decisão (só
restringem). Sem ele, o resultado é o mesmo de antes, que é como o D1 e o D4 chamam hoje (teste OP-06).

### O que conta como ampliação (exige passkey do Renato)
Horário maior, exceção retirada, voltar a `disponivel`, impedimento retirado ou encurtado, `max_simultaneas` maior, `intervalo_min`
menor. Especialidade nova não é ampliação: não concede canal, tipo de ordem, alcance nem limite (a escolha continua presa a tipo, papel e
acionamento). Qualquer mudança de `operacao` ou `natureza` exige evento `operacao` no histórico.

## Entregas de referência usadas (só leitura)
Nenhum commit do D1 ou do D4 diz "congelado". Usei a última entrega de cada um no assunto, e o contrato que o D2 declarou congelado:
- D1 `040253f` (`claude/d1-maestro-piloto`, PR nº 16): distribuidor, cenários, ENTREGA (E-4 a E-7).
- D4 `467dbe4` (`claude/d4-acionamento-d4-d8`): acionamento de D4 a D8, perfil individual. Fila e coordenação do D4 em `5e13325` (v16), pela cópia do D1.
- D2 `a2262eb` (`marco/v0.1.30` do ia-propria-solutions): `contratos/central-A1-A11-congelado.json`, sha256 do documento `490e81b1…` (igual ao de `marco/v0.1.25`).

## Validação
`validacao/entregas-congeladas.mjs --d1 <worktree 040253f> --d4 <worktree 467dbe4> --iap <clone do ia-propria-solutions>`: 9 de 9.
- D1: com as especialidades do Registro no lugar da proposta, o distribuidor dá exatamente as mesmas sugestões (Registro real e cenário B).
  Com os horários do Registro, às 4h da Bahia só o D1 fica livre; às 10h, o resultado é igual ao do cenário B.
  O `entrega.mjs` do D1 aceita o ramo do D1 e da IAP e recusa os de D4, D6, D7 e D8 (E-6), exatamente como o Registro informa.
- Suítes do D1 com o Registro novo dão o mesmo resultado que com `6e2cadf`: distribuição 14/15 (a DS-1 espera D4, D6 e D8 fora do
  Registro, como em `da249c4`; falha igual desde a entrega 5), ciclo 10/12 e sugestões 0/1 iguais nos três Registros, correções 10/10.
- D4: `perfilDe` aceita a janela individual de D4 a D8 e mantém `ativo = false`; o ramo `claude/dN-<ordem>` passa na regra do despachante.
  Suíte do D4 com o Registro novo no lugar de `6e2cadf`: 29/29 (PG16 descartável).
- D2: contrato intacto; o ramo `entrega/<ordem>` do A10 é o que o Registro dá à IAP e passa no E-6; o emissor `d2-hml` segue inativo e
  o canal de API da IAP está desligado.

## Testes e contraprova
- `node --test registro-agentes/testes/*.test.mjs`: 129/129 (114 de antes + 15 em `operacao.test.mjs`). Fixtures com datas de 21/12 foram
  movidas para depois dos eventos de 22/12 (entrega 5 deslocada em 28 h; F1–F3; E2-13); R1 conta 9 cadastros; E4-02 tira a IAP dos excluídos.
- Contraprova: 112/112 (C86–C112 novas; C35 e C38 reapontadas porque a operação entrou na conta do acionamento). `evidencias/contraprova.txt`.

## Pendências do Renato
1. Ramo de entrega de D4 a D8: o D1 aceitar `claude/dN-<ordem>` (proposta do D4, `proposta-d1/barreiras-d4-d8.patch`) ou cada um
   receber `entrega/ord-*` no alcance (ampliação com passkey; a regra de exclusividade de ramo teria de passar a ser por ordem).
2. Tipos legados `revisar` e `auditar` do D1 e do D2 (fora da função de execução): reduzir mexe na delegação da Joana.
3. Webhook `ia-propria` ligado no HML (relido em 22/12 11:48Z, igual a 20/12). No Registro não aciona.
4. Horários propostos de D2 e D4 a D8 (seg a sex, 8h às 18h da Bahia, sem Natal e Ano-Novo).
5. Consolidar o canal `webhook-iap` do D2 no cadastro da IAP (hoje os dois descrevem o mesmo interruptor do HML).
