# Joana RC3: candidata única para a homologação assistida no Galaxy

D1, 22/12/2026. Ramo `claude/d1-joana-rc3`, a partir da RC2 `a05bed8`, que fica **preservada** no ramo `claude/d1-joana-rc2` (o D4 pediu que ela continue como referência dos 4 arquivos dele).

Sem merge, sem implantação, sem HML e sem despesa. Nenhum ramo de outro desenvolvedor foi alterado. Os testes dos outros rodaram de worktrees destacados: D5 `6627da0` e `701b154` (solutions-tests), D8 `dcae64d` e D4 `3453db7`.

## O que entrou

| # | Origem | Onde | Mudança |
|---|---|---|---|
| 1 | **D7 `2b109f3`** (merge `04bf773`) | index.html, histórico | Imagem sem texto não aparece duas vezes. Depois do "+ Nova" com a 1ª mensagem sem rede, a aba passa a estar na conversa reenviada. O anexo reenviado sai da caixa e o nome aparece na mensagem. |
| 2 | **D4 R-1** (`3453db7`, proposta-r1-r2) | adaptador | "+ Nova" tocado com o 1º envio ainda em curso não reabre a conversa encerrada. |
| 3 | **D4 R-2** (idem) | cliente | Envio sem resposta da rede vira "sem conexão" após 45 s (180 s com anexo) e repete com o mesmo id. Não prende mais a fila. |
| 4 | **D8 R-1** (`dcae64d`) | encaixe | `novaConversa` sem a pessoa não faz nada. Antes limpava as entregas de todos daquele projeto. |
| 5 | **I-1** (D5 `701b154`) | encaixe + index | A mensagem recusada no reenvio (ex.: sessão vencida) volta para a pessoa, com aviso e bolha "Não enviada: …". Nada some calado. |
| 6 | **I-2** (D5) | index | O anexo entregue pelo reenvio sai da caixa. **Já vinha no D7**, então não foi duplicado. |
| 7 | **I-3** (D5) | encaixe + index | O que ficou guardado vai antes da mensagem nova. O reenvio traz o projeto e limpa a caixa e o rascunho do projeto certo. Recarregar e tocar Enviar não grava duas vezes. |

**Alinhamento D5 × D7 × D8 (sem duplicar):**
- O **encaixe** da proposta do D5 entrou inteiro, como o D8 pediu (dono do encaixe).
- No **index**, a fila guardada continua sendo a do D7 (lista com `{ texto, proj, arquivos }`).
- Do D5 entraram só os dois pontos que o D7 não cobre: a recusa que devolve o texto, e o projeto vindo do próprio reenvio. O `Map` do D5 não entrou.

**Ressalvas que ficam com o dono:**
- **D8 R-2:** a pessoa do `novaConversa` é o mesmo `sessao.user.id` do `enviar`. A RC3 mantém isso.
- **D8 R-3:** a mesma imagem duas vezes no mesmo protocolo fica ligada só à 1ª mensagem no banco. É regra do D4 (`on conflict (protocolo, sha256)`). Não muda a Joana, que recebe a imagem nas duas pela continuidade (C-11 validado).
- **D8 R-4:** o "+ Nova" completo, com a página da RC inteira, é validado aqui no e2e C-05: 12/12.

## Resultados (`evidencias-rc3/`)

| Suíte | RC2 `a05bed8` | **RC3** |
|---|---|---|
| **D5, 22 situações na tela real** (`701b154`) | 17/22 (T-07, T-10, T-12, T-13, T-17) | **21/22**. T-10 é intermitente sob carga: isolado, 2/2 na RC2 e 2/2 na RC3 |
| D5, 56 testes (`6627da0`): canal · fila · protótipo | 14 · 14 · 28 | **14 · 14 · 26**. Ver SA-11 abaixo; P-06 é intermitente (passou 2/2 repetido) |
| D7: histórico e caixa · nova conversa · conversa limpa · prévia · D5 integrado | 16 · 4 · 6 · 7 · 2 | **20 · 4 · 6 · 7 · 2** (inclui E-01 a E-03 do D7) |
| D8: encaixe RC2 (v4 e v5.4) · integração · C-7 anexos | 5 · 12 · 8 | **5 e 5 · 12 · 8** |
| D4: sondas do adaptador · sondas do banco | 6/8 (R-1 e R-2 falham) · 4/4 | **8/8 · 4/4** |
| D4: suíte completa (d4, d4v16, d4v16sem) | 175 · 86 · 86 | **175 · 86 · 86** |
| Adaptador RC2 (R-01 a R-05) | 5/5 | **5/5** |
| **Ponta a ponta** (tela + rota D4 + banco + função v1.5 real) | 12/12 | **12/12**. Toque → resposta inteira 3,4 / 4,4 / 4,3 s; 22/22 execuções sem falha |
| Ida e volta no canal v4 de hoje (J-00 incluído) | 21/21 | **21/21** |
| Painel do D6 (comunicação) | 3× 57/57 | **3× 57/57** |
| **PTS** (`testes/joana/rc3-pts.test.mjs`) | — | **4/4** |
| PTS, prova do D4 (`compat-d1/provar.sh 51e45cf`, v2.14 `ec0bc55`) | — | **CO-1 a CO-8: 8/8**. Com a v2.14 na árvore, a Joana do D4 passa 175 · 86 · 86 com a decisão segura no mesmo banco |

**SA-11 (protótipo do D5, fora da candidata):**
- Na bolha do reenvio, o D7 escreve "Anexos: nome", como no envio direto.
- O protótipo do D5 casa a bolha pelo texto exato e não a confirma.
- Prova: só com o merge do D7 (`04bf773`) falha. Mostrando o anexo como chip numa cópia descartável, passa 2/2.
- A tela real não usa o protótipo. Se ele for integrado depois, o D5 deve ignorar a linha "Anexos:" na comparação, ou o D7 trocar para chip. A RC3 mantém o padrão do D7.

## Fluxo completo (item 5 da ordem)

| Fluxo | Coberto por |
|---|---|
| Mensagens: seguidas, fora de ordem, 1ª sem rede e a 2ª abrindo a conversa | e2e C-01, C-02; D5 T-01 a T-04, T-06, T-08 |
| Anexos: repetidos, só imagem, sem ciência, revogação, anexo reenviado | e2e C-03, C-04, C-08; D5 T-05, T-07; D7 E-03 |
| Histórico: recarga, ordem, sem repetir | e2e C-11; D7 histórico 20/20; D5 T-03, T-05 |
| Nova conversa | e2e C-05; D7 4/4; D8 R2-01 a R2-03; D4 R-1 |
| Perda de conexão: queda, recarga no meio, rede sem resposta, sessão vencida | D5 fila 14/14 e T-08, T-13, T-17; D4 R-2; adaptador R-01 a R-05 |
| Troca de projeto | D5 T-11, T-12, T-17; D8 R2-02 |

## PTS v2.14: nenhuma volta para a v2.2

- A RC3 **não muda nada em `supabase/`** em relação à main (PTS-01).
- A tela chama 5 rotas da pts-hml. Todas existem na v2.14, e as do painel **não existem** na v2.2. A tela exige a v2.13 ou mais nova, que é a do ambiente (PTS-02).
- As peças da Joana (rota, adaptador, cliente, encaixe, função integral) não usam a pts-hml (PTS-04).
- **NÃO publicar a pts-hml a partir desta árvore.** `supabase/functions/pts-hml` é a v2.2 herdada da main, e publicá-la faria o ambiente voltar da v2.13 para a v2.2. A pts-hml segue pela implantação própria (`supabase/implantacao/pts-hml-v2.13` e a entrega K4K2A3 v2.14).
- Trazer a v2.14 para a árvore é a proposta do D4 (`compat-d1/DIFERENCAS-PTS.md`). Ela não entra aqui porque é escopo da Central e da decisão segura, não da Joana, e não muda nenhuma peça da Joana.

## Instalação (só com autorização do Renato)

A ordem é a mesma da RC2. O que muda é só o conteúdo dos arquivos.

1. **Banco, D4:** `joana-estudio-d4/sql/d4_joana_estudio.sql`. É igual ao da RC2, porque a RC3 não mexe no SQL. Antes de aplicar, o login MCP da Joana tem de estar ativo.
2. **Banco, D1:** `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55.sql`.
3. **Função:** `joana-integral-tst` com `protocolo/joana-integral/v15/funcao/`.
4. **Rota:** `estudio-joana` com `joana-estudio-d4/rota/estudio-joana.ts`.
5. **Tela:** `index.html`, `paineis/estudio-joana-historico.js`, `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js`, `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs`. Conferir os SHA-256 de `SHA256SUMS-RC3`.

Reversão: `REVERSAO.md`, seção RC3. Roteiro no tablet: `ROTEIRO-HOMOLOGACAO-RC3.md`.

## Impedimentos objetivos

1. **Implantação:** depende de autorização expressa do Renato. No HML está a integral v1.4, e a tela no ar é a da main.
2. **Login MCP da Joana** ativo antes do passo 1 (CV-2 do D4).
3. **Tablet físico:** nada foi testado em aparelho real. O Tab S9 foi emulado pelo D5.
