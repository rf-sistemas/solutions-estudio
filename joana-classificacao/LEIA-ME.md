# ORD-20261227-7N61AYDE · falsos impedimentos (339, 373, 520), resposta real na tela e motivo do limite
TSK-20261227-HSR21B. **LABORATÓRIO: nada instalado, aplicado no HML, mesclado ou gasto.** Instalar só depois do parecer do D3, por sessão assistida.

## O que estava errado
| Mensagem | O que a Joana disse | Causa |
|---|---|---|
| 339 | condição «após a entrega» | a regra de condição lê ", após …" no começo da oração, mas aqui é o passo seguinte do ciclo (D3 depois da entrega) |
| 373 | condição «sem ultrapassar autorizações assinadas…» | `autoriz…` e `depend…` contam como consentimento pendente, mas são limite de segurança e item do relatório |
| 520 | condição «Validar em laboratório» | `valid…` conta como consentimento, mas aqui é trabalho do D1 |
| 520 e 522 na tela | «Mensagem registrada.» | `estudio_joana._texto_sem_registro` apaga a linha inteira que começa com "Registro:"; a resposta era uma linha só |
| 522 | «limite de 9 encaminhamentos» | o 9 é o USO; o teto era 6 (hoje 24) |

## O que muda
- **`neutro.mjs` + `sql/enc_neutro.sql`** (paridade JS/SQL): antes de procurar condição, tira só estas formas exatas:
  - "após/depois da entrega … ao D3 / para auditoria";
  - "sem ultrapassar/exceder/violar … autorizações/permissões/aprovações";
  - "o que depende da **minha** assinatura/autorização/aprovação" (só de quem pede; "do Renato", "da sua" etc. continuam condição);
  - "Validar em laboratório", no imperativo e abrindo a oração ("… precisa testar **e** validar em laboratório" continua condição).

  Fora dessas formas, a regra antiga continua valendo.
- **`encaixar.mjs`**: aplica isso à função em uso (Edge v23), arquivo por arquivo. Muda `intencao.mjs` (condição, trecho citado e "D3 auditará somente essa alteração" fora da contradição do comando), `encaminhar.mjs` (motivo do limite: "teto … atingido (N usados nas últimas 24 h)") e a versão em `nucleo.mjs` (`+classif1`). Acrescenta `neutro.mjs`. Base diferente ou troca que não casa = PARA, sem gravar.
- **`sql/texto_sem_registro.sql`**: a linha "Registro:" que é RESULTADO da Joana nativa ("NÃO encaminhado", "nada foi…", "tarefa…", "missão…", "janela…" etc.) aparece sem o rótulo. Outra linha "Registro:" (ex.: "auditoria interna", teste A02 do D4) continua fora. "Mensagem registrada." só quando não sobra nada legível.
- Cada SQL tem a sua volta (`*_volta.sql`) e confere a base antes (md5); aplicado duas vezes, PARA.
- **Inalterados**: verificação de base, autoria e recusas, entrega única, continuidade, janelas, guardas, `encaminhar_max_dia` (24) e tetos da Central.
- A gramática do comando também não muda: a ressalva do envio, o adiamento, o veto e o ato exclusivo seguem como estavam.

## Ordem de instalação (quando autorizada)
1. função: `encaixar.mjs` sobre a função em uso;
2. depois, se for o caso, o encaixe do D2 (que aceita as duas bases);
3. SQL: `enc_neutro.sql` e `texto_sem_registro.sql`, em qualquer ordem.

Nenhuma das 15 funções do pacote do D2 é tocada; `conferir.sql` do D2 continua 15/15.

## Testes (`bash joana-classificacao/testes/rodar.sh`; dados reais buscados no solutions-tests privado, 0ed2dc2)
| Suíte | Resultado |
|---|---|
| Antes (função em uso) | C-01..03 e L-01 falham: é o defeito |
| Depois: 339, 373, 520, 17 contraprovas e limite | 21 ok, 0 falhas, 2 achados pré-existentes marcados (todo) |
| SQL em PG16 descartável: paridade frase a frase (27 frases), 520 aceito por comando no banco, base, volta e tela | 7 de 7 |
| Defeitos plantados (inclusive JS e SQL divergindo) | 7 de 7 pegos |

Evidências em `evidencias/`. A tabela acima é da 7N61AYDE; não foi repetida depois da correção abaixo.

## Correção 1 (ORD-20261227-YEB1XTEH, parecer do D3 em V8063P6L)
A regra soltava condição real. Mudaram só dois padrões, em `neutro.mjs` e `sql/enc_neutro.sql`: o da 520 perdeu a alternativa "e"; o da 373 aceita só "minha", e não vale se a segunda parte for de outra pessoa ("… ou da autorização do Renato"). O hash do `neutro.mjs` em `integracao-d2/funcao/base.SHA256SUMS` acompanhou, senão o instalador do D2 pararia.

`bash joana-classificacao/testes/rodar-sem-privado.sh` roda sem o solutions-tests: `intencao.mjs` e `veto.mjs` exatos da função em uso e o SQL com o md5 conferido, tirados do histórico deste repositório. Resultado em `evidencias/yeb1xteh.txt`: 27 de 27, SQL e paridade 5 de 5, 8 de 8 defeitos pegos.

**Falta provar** (a rotina não alcança o solutions-tests):
- 339, 373 e 520 com o **texto real**; aqui só com textos fictícios feitos dos trechos citados acima;
- as **cinco** frases do parecer: só duas vieram na ordem. As outras cinco contraprovas novas são minhas, da mesma família;
- `rodar.sh`, `integracao-d2/testes/rodar.sh` e o instalador do D2 com o hash novo.

Observação para o D3: a vírgula continua abrindo oração, então "O Bruno vai testar, validar em laboratório primeiro." ainda sai como trabalho. Não mexi: não foi pedido e pode mudar a 520 real.

## Limites e achados para o D3
1. O texto do limite foi corrigido na função (JS): o banco ainda manda "limite de N"; a função diz que N é o uso. O teto só aparece se o banco mandar `teto` (hoje não manda). Pôr o teto no banco exige mexer em `joana_encaminhar`, que é uma das 15 funções do pacote do D2: fica para depois.
2. Com o `texto_sem_registro.sql`, o titular passa a ver na tela os códigos TSK/ORD que estão no recibo da Joana. O protocolo DEM e os hashes continuam saindo. O mesmo ajuste precisa entrar em `joana-estudio-d4/sql/d4_joana_estudio.sql` quando o D4 refizer o pacote (não mexi no arquivo dele).
3. Achados que já existiam, não alterados:
   - "Encaminhe ao D1 após a entrega do material pelo fornecedor" (com «após» no meio da oração) não é lido como condição;
   - "Encaminhe ao D1: publique em produção…" sai como comando ao D1, que não publica.
4. Não houve prova no HML nem no Deno/Supabase: a função rodou no Node, o banco no PG16 descartável.
