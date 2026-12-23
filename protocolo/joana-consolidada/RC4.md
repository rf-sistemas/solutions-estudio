# Joana RC4: RC3 + delta do D7 (`2b109f3` → `f52b504`)

D1, 22/12/2026. Ramo `claude/d1-joana-rc4`, a partir da RC3 `292f106`, que fica **preservada** no ramo `claude/d1-joana-rc3`.

Sem merge ao main, sem implantação, sem HML e sem despesa. `supabase/` não foi alterada, e a pts-hml não é publicada. Nenhum ramo de outro desenvolvedor foi alterado.

## O que mudou em relação à RC3

| Item | Onde | Decisão |
|---|---|---|
| Delta do D7 `f52b504` | `paineis/estudio-envios.js` (novo), `index.html`, `estudio-caixa.js`, `estudio-joana-historico.js`, testes do D7 | Entrou inteiro (merge `9043cc1`). |
| I-1, I-2, I-3 | — | **Ficam só na camada do D7**, sem duplicar. |
| Ouvinte do reenvio da RC3 no index | `index.html` | **Saiu.** O D7 tirou o ouvinte, e o `estudio-envios.js` faz o mesmo papel. Essa era a única diferença da RC3 no index, e o conflito foi resolvido com a versão do D7. |
| Bloco do D5 no encaixe | encaixe | **Saiu.** O D7 já faz "o pendente vai antes", em `EstudioEnvios.anteriores`. O encaixe voltou ao contrato do D8: `c4fa4e3` + C-11 + R-1 do D8. Com os dois ao mesmo tempo, o reenvio rodaria duas vezes antes de cada mensagem. |

**Contratos preservados:**
- **D4:** o SQL, a rota, o cliente e o adaptador são idênticos aos da RC3, com R-1 e R-2 incluídos.
- **D8:** o encaixe é o do dono, com C-11 e R-1. O D7 usa só a API pública dele (`enviar`, `retomar`, `novaConversa`, o evento de reenvio e a fila em leitura).
- **D8 R-2:** a mesma pessoa em todos os caminhos, agora pelo `pessoaJoana()` do D7.

## Intermitências e divergência (pedido da ordem)

| Caso | Achado | Conclusão |
|---|---|---|
| **T-10** (e T-11, visto 1 vez) | As 22 situações rodam em **4 grupos paralelos**, cada um com navegador e Postgres, numa máquina de 2 núcleos. O teste espera um **tempo fixo de 2 s** depois de recarregar e só então lê a conversa, que ainda não carregou (a resposta vem `[0, 0]`). | É do **teste**, não da Joana. Em paralelo deu 22, 21 e 20 de 22. Em série, as 22 deram **22/22**. Isolados, T-10 e T-11 passaram **6/6**. Sugestão ao D5: esperar a mensagem aparecer, e não um tempo fixo. |
| **P-06** | Falhou 1 vez na RC3, na rodada completa em paralelo. | Na RC4 passou **4/4** (rodada completa + 3 isoladas). Mesma causa de carga. |
| **SA-11** | Na RC3, a bolha do reenvio levava "Anexos: nome" no texto, e o protótipo do D5 não casava a bolha. | **Resolvido pelo delta do D7.** Na RC4, SA-11 passa **4/4**. |
| P-02 (protótipo do D5) | Falhou 1 vez em 28. | Intermitência já declarada pelo D5 no próprio protótipo, que não está na candidata. |
| **E-04 do D8** (C-7, atualizar durante o envio) | Falhou na RC4. Repetido, falha também com o encaixe **da RC2 (do dono)**: 1 vez em 3. Com o da RC4: 3 de 3 passam. | **Pré-existente** e intermitente no laboratório do D8: "o envio antigo ficou guardado" depois de recarregar. Fica com o D8. |

## Resultados (`evidencias-rc4/`; o que não mudou vem de `evidencias-rc3/`)

| Suíte | RC3 | **RC4** |
|---|---|---|
| D5, tela real (22 situações) | 21/22 | **22/22 em série**; em paralelo 22, 21, 20 (T-10 e T-11, só tempo) |
| D5, 56 testes: canal · fila · protótipo | 14 · 14 · 26 | **14 · 14 · 27** (P-02 do protótipo); SA-11 e P-06 4/4 |
| D7: histórico e caixa · nova conversa · conversa limpa · prévia · D5 integrado | 20 · 4 · 6 · 7 · 2 | **28 · 4 · 6 · 7 · 2** (V-01 a V-08 do D7) |
| D8: encaixe v4 e v5.4 · integração · C-7 | 5 e 5 · 12 · 8 | **5 e 5 · 12 · 8** (E-04 intermitente, igual ao encaixe da RC2) |
| Ponta a ponta (função v1.5 real) | 12/12 | **12/12**. Resposta inteira 3,4 / 4,2 / 4,9 s; 22/22 execuções |
| Ida e volta no canal v4 (J-00 incluído) | 21/21 | **21/21** |
| D6, comunicação | 3× 57/57 | **3× 57/57** |
| Adaptador (R-01 a R-05) · PTS (PTS-01 a PTS-04) | 5/5 · 4/4 | **5/5 · 4/4** |
| D4: suíte, sondas e prova PTS | 175 · 86 · 86; 8/8 e 4/4; CO 8/8 | **reaproveitado**: os arquivos do D4 e de `supabase/` são idênticos aos da RC3 |

## PTS v2.14

Não mudou nada em relação à RC3:
- a RC4 não toca em `supabase/`;
- as rotas da tela existem na v2.14;
- **NÃO publicar a pts-hml desta árvore**, porque ela é a v2.2.

## Instalação (só com autorização do Renato)

Os passos 1 a 4 são os mesmos da RC3: banco D4, banco D1, função e rota.

O passo 5 é a tela, que agora tem **7 arquivos**:
- `index.html`
- `paineis/estudio-envios.js`
- `paineis/estudio-caixa.js`
- `paineis/estudio-joana-historico.js`
- `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js`
- `joana-estudio-d4/nucleo/cliente-estudio.mjs`
- `joana-estudio-d4/adaptador/canal-joana-d4.mjs`

Os SHA-256 estão em `SHA256SUMS-RC4`. Reversão: `REVERSAO.md`, seção RC4. Teste físico: `ROTEIRO-GALAXY-FISICO-RC4.md`.

## Impedimentos objetivos

1. A implantação depende de autorização expressa do Renato.
2. O login MCP da Joana tem de estar ativo antes do passo 1.
3. O teste físico no Galaxy depende de a RC4 estar no ar.
