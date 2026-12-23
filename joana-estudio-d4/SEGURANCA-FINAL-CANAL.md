# Demanda nº 20 · D4 · Segurança final do canal da Joana (v4) — delta sobre be0b5be

Base: `be0b5be` (3ª missão). Pareceres considerados:
- **D3 966e5eb**: solutions-tests `claude/project-thread-wintq1`, `homologacao/od016/canal-joana-d4-be0b5be-20261220/`;
- **D5 1dacd07**: `claude/d5-auditoria-integracao-aba1ad3`, `validacao/d5-integracao-aba1ad3/PARECER.md`.

**Decisão da coordenação:** o Motor Claude e as suas credenciais ficam **preservados**. Nada aqui retira ou desativa chave. A barreira contra consumo não autorizado é a guarda v4, no servidor.

Nada foi implantado, ativado, publicado ou aplicado. Sem credencial nova e sem despesa. A entrega de custos (`claude/d4-custos-ia` @52817ca) e a v16 (1e0fdff) não foram tocadas. Nenhum arquivo do D6, D7, D8 ou D1 foi alterado.

## 1. Achados → correção → prova

| Achado | Correção (v4) | Testes / mutações |
|---|---|---|
| **N-1** (D3, MÉDIO) `x-interno` + `continuar` iniciava trabalho pago para QUALQUER pedido, sem guarda | `conferirContinuacao` antes do caminho interno (1 linha acrescentada no `index.ts`). Passa só com **todas** estas condições: (a) estado salvo do trabalho, senão 409, porque sem estado o `continuar` começaria trabalho novo; (b) pedido do Motor **ligado a um uso consumido**: `vincularMotor` logo depois do consumo, tabela `vinculos_motor` só de inserção, um uso para um pedido; (c) autorização não revogada e dentro da validade; (d) **passkey e validade assinada conferidas de novo** com a chave fixada; (e) no máximo **12 continuações por uso**, em `continuacoes_motor`, só de inserção, cada uma com evento na cadeia. Os pedidos 1 e 2 que estão abertos no HML são recusados (409 ou 403; sem o SQL, 503) | Q05; G02 (8 linhas; `trabalhar(` só em 2 lugares, ambos guardados); S57–S59, J33–J35, J43–J44 |
| **N-2** (D3, MÉDIO) UPDATE reabria autorização gasta ou vencida | **Limites pelo corpo assinado:** `limitesDoCorpo` lê usos, horas e `em` do corpo que a passkey assinou. A guarda recusa uma autorização vencida (`em + horas`), com hora no futuro ou com usos esgotados. A contagem vem dos **registros só de inserção** (o maior valor entre `usos_motor` e os eventos `motor_uso`), nunca da coluna `usos`. **No banco:** gatilho em `autorizacoes_motor`. Ele não deixa alterar nada depois de gravado (só `usos` +1, um por vez, e revogar uma vez) e não deixa apagar. Na gravação, `usos_max` e `expira_em` têm de bater com o corpo. `usos_motor` também só aceita inserção | Q01 (a sonda N-2 do D3, literal), Q02, Q03; S52–S56, S69, J29–J32, J36 |
| **G-5** (D5, MÉDIO, lado D4) reenvio depois de resposta perdida = segundo trabalho pago | o mesmo `uso` reapresentado → **409**, sem gastar e sem repetir o trabalho. Antes, a v3 deixava passar como "repetido" | Q04; J31 |
| **V-1** (D3, MÉDIO) "aprovado" sem vínculo | `PARECER:` só vira aprovado ou correção se cumprir **todas** estas condições: (1) ordem revisar/auditar endereçada ao **revisor** (`desenvolvedor-3` ou o revisor da tarefa); (2) nunca o executor da tarefa nem quem fez a entrega; (3) `ordem=` é a **própria** ordem; (4) `commit=` é o da **última entrega** registrada, e só depois dela. Fora disso fica `revisao` (em revisão), com o motivo em `vinculo_recusado`, visível **só para a Joana** | Q06 (V-a, V-b, V-c do D3 + commit de entrega anterior); T02 continua passando; S60–S65 |
| **B-1** (D3, BAIXO) cadastro e ciência aceitavam o texto `"renato.couto"` | `autorizar_acesso` e `registrar_ciencia` exigem o corpo `ESTUDIO-CADASTRO/1 acesso <projeto> <pessoa> <papel> <em>` (ou `… ciencia <projeto> anexos_para_joana <em>`) com a assinatura WebAuthn ligada a ele. A hora vale ≤ 10 min, e cada corpo **serve uma vez só** (`cadastro_assinaturas`, só de inserção). `_membro` só aceita a linha se o corpo bater com projeto, pessoa e papel e se a assinatura estiver ligada. **A rota confere o ECDSA** de todas as linhas ativas da pessoa com a chave fixada (`rota/conferir-cadastro.ts`). Uma linha forjada suspende o acesso daquela pessoa (403). Sem a conferência injetada, a rota devolve 503. Revogar continua sem passkey, porque só reduz acesso. **Tela de assinatura preparada** (`assinatura/`, não publicada): serve para cadastro, ciência e Motor Claude | Q07, Q08, Q12; T01/T07 adaptados; S66–S68, J37–J39 |
| **G-3** (D5, ALTO, lado D4) `deMensagemD6` descartava imagem e áudio sem erro | aceita o formato que o D6 entrega à SOL (`{mensagem, texto, imagem, audio, duracao, hash_marcada}`, data URLs soltos). Imagem ou áudio que não dá para ler → **422**; `audio` sem `dados` → 422. Nunca some em silêncio. O lado D6 (pacote do canal com imagens) continua com o D6 | Q09 (a sonda J-06 do D5, reproduzida sem o navegador); J40 |
| **G-10** (D5, BAIXO, lado D4) o hash do D6 é do data URL (texto), o do D4 é dos bytes | o adaptador confere `hash_marcada` / `hash` do D6 **contra o próprio data URL** (409 se não bater). Calcula o SHA-256 **dos bytes** no aparelho e confere com o que o servidor gravou (409). Os campos internos `_hash_d6` e `_dataurl` nunca vão ao servidor | Q10; J41–J42 |

## 2. AUTORIZA-IA/1 (compatibilidade futura, sem gestão financeira)

O formato é lido só para consulta (`52817ca:custos-ia-d4/nucleo/autorizacao.mjs`): JSON canônico com `"formato":"AUTORIZA-IA/1"`, assinado pela mesma passkey. A forma de conferir é a mesma, `conferirPasskey`.

- A guarda **reconhece** esse corpo e **recusa**, com o motivo "AUTORIZA-IA/1 ainda não habilitada no Motor".
- Quando a coordenação habilitar, ela entra como exigência **a mais**, nunca substituta. O pedido continua precisando da autorização por texto (`ESTUDIO-MOTOR-AUTORIZA/2`).
- `quemParaAutorizaIA(conferido, {funcionario, ia})` já entrega as dimensões de `Autorizacoes.cobre()`: funcionário, projeto, IA, demanda = protocolo e a autorização do Motor.
- O ponto de encaixe é **antes** de `consumirMotor`, ou na reserva de `claudeComOrcamento`, que fica dentro de `trabalhar`.

Prova: Q11.

## 3. Roteiro (`pacote-1a-utilizacao/ROTEIRO.md`) — o que mudou

- **Saiu o passo 0b** (retirar a chave). As chaves ficam.
- **A guarda vem primeiro.** Sem o SQL ela devolve 503: fecha o gasto automático já no 1º passo.
- **Novo passo 2a:** publicar a tela de assinatura no endereço da passkey.
- O cadastro (passo 4) é assinado.
- A rota recebe `criarConferenciaCadastro`.
- A volta **nunca** retorna o wrapper a 59075ff, porque, com as chaves presentes, isso reabriria o Motor sem guarda.
- O Claude fica como **opção autorizada**: um pedido, um texto, 1–3 usos, 1–24 h, assinados na tela.
- Na 1ª utilização não se assina autorização nenhuma: o Motor fica bloqueado.

## 4. Resíduos (honestos)

1. **Dono do banco ou superusuário** que desligue os gatilhos **e** apague linhas de `usos_motor` **e** eventos `motor_uso` consegue zerar a contagem. Mesmo assim:
   - ele não ultrapassa a **validade assinada** (no máximo 24 h, e 1 h na recomendação);
   - `conferir_cadeia` acusa os eventos apagados.

   Nenhum controle dentro do mesmo banco resolve isso por completo. Para a 1ª utilização autorizada do Claude, recomendo **1 uso e 1 hora**.
2. **Ciência:** o banco confere a forma e a ligação. O ECDSA da ciência será conferido do lado da Joana (MCP) quando o patch do MCP entrar. Na 1ª vez a ciência fica **desligada** (C-3).
3. **B-4 `aprovar` sem guarda:** inalterado. `publicar` não chama a IA. `claude()` só é chamado dentro de `trabalhar()`, e `trabalhar()` só por `pedido` e `continuar`, os dois guardados. O G02 conta isso.
4. **Tela de assinatura:** só funciona publicada no endereço da passkey (`rf-sistemas.github.io`). `custodia/renato-passkey.json` está na `main` 96b1317, não neste ramo. Publicar é decisão do Renato, com o D7.
5. **D8 / D6:**
   - a rota precisa ser hospedada com `cadastro` injetado;
   - o "Automático" da SOL v12 continua indo ao Motor (G-1). Com a guarda v4 isso vira 428/403, sem gasto;
   - o pacote do D6 com imagens (G-3, lado D6) e o G-8 são deles.

## 5. Defeito encontrado no harness de mutações (entregas até be0b5be)

Desde que a guarda passou a importar `custodia/ordens-core.mjs` (3ª missão), a cópia temporária usada por `testes/mutacoes.sh` não tinha `custodia/`. Com isso, `componentes.test.mjs` e `terceira.test.mjs` falhavam **na importação**, e toda mutação verificada por eles "morria" por esse motivo, não pela regra mutada.

**Os 79/79 de be0b5be não valem para as mutações verificadas por essas suítes.**

Correção:
- a cópia agora tem `custodia/` (link);
- dois **controles neutros** (C00, só comentário na guarda; C01, só comentário no SQL) têm de ficar **vivos**; se morrerem, o script para com "HARNESS QUEBRADO".

Resultado da rodada completa: **113/113 mortas**, com os controles C00 e C01 **vivos** (`evidencias/saida-mutacoes.txt`). Isso inclui as 79 antigas, agora válidas. Na 1ª rodada honesta, 9 sobreviveram (S54, S60, S61, S68, S69, J08, J35, J37, J39). Os testes foram reforçados (Q01–Q03, Q05–Q08) até todas morrerem. As suítes normais (`rodar.sh`) não eram afetadas: elas rodam no repositório, onde `custodia/` existe.

## 6. Resultados

- `rodar.sh` (Postgres 16 descartável, 3 bancos): **214/214**. São 90 no d4, 62 no d4v16 (v16 5e13325, com o gatilho) e 62 no d4v16sem (`evidencias/saida-testes.txt`).
- Sondas do D3 `d20b.test.mjs` (966e5eb, sem alteração) sobre a v4: **as 4 falham pelo motivo certo**. N-2: o banco recusa o UPDATE. V-a, V-b e V-c: `em_revisao`, não `aprovado` (`evidencias/saida-sondas-d3-966e5eb-sobre-v4.txt`).
- Sonda J-06 do D5: reproduzida sem o navegador em Q09 (2 anexos).
- `tsc --strict`: 0 erros (`evidencias/saida-tsc-v4.txt`).
- `implantacao/estudio-motor/conferir.sh`: 59075ff, 418354e e 96b1317, cada um + o patch = `index.ts` (8 inserções, 0 remoções).

## 7. Arquivos do delta

- **Novos:**
  - `SEGURANCA-FINAL-CANAL.md`;
  - `rota/conferir-cadastro.ts`;
  - `assinatura/assinar-estudio.html`, `assinatura/assinar-estudio.mjs`, `assinatura/corpos.mjs`;
  - `testes/quarta.test.mjs`;
  - `testes/apoio/acessos-ficticios.mjs`, que substitui o `20_acessos_ficticios.sql` removido.
- **Alterados:**
  - `sql/d4_joana_estudio.sql` (v4) e `motor/guarda-motor.ts` (v4);
  - `implantacao/estudio-motor/index.ts` (+2 linhas; agora 59075ff + 8) e `guarda-sobre-59075ff.patch`, `conferir.sh`;
  - `rota/estudio-joana.ts` e `adaptador/canal-joana-d4.mjs`;
  - `pacote-1a-utilizacao/` (ROTEIRO, 00, 04, 06, wrapper, conferir-pacote.sh, MANIFESTO);
  - os testes antigos, ajustados ao contrato 4 e ao cadastro assinado: G01, G02, K08, N02, T01, T07, T08 e `assinar.mjs` (chave de teste determinística e fictícia);
  - `testes/mutacoes.sh` (link, controles, S52–S69, J29–J44), `rodar.sh`, `base.sh`, `ciclo.test.mjs`;
  - `demo/ciclo-completo.mjs`, `LEIA-ME.md`, `CONTRATO-JOANA-ESTUDIO-2.0.md` (2.2.0).
- `sql/d4_joana_estudio_volta.sql` **não mudou**: o `drop schema … cascade` já leva as tabelas novas.
