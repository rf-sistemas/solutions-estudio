# Pacote único · implantação assistida em HML · 1ª conversa real Renato ↔ Joana pelo Solutions (D1, 20/12/2026)

**Nada foi implantado.** ★ = ato do Renato. Cada passo tem conferência do D3. Este pacote é a parte do D1. As demais peças são dos donos (D4, D7, D8), sem cópia.
Não aplicar o R-A do D1 (`371f292`): o canal é o do D4.

## Peças
| Peça | Dono · commit | Arquivo |
|---|---|---|
| MCP da Joana v17 = v16 `5e13325` + B9 `central_avisos` + ferramentas do D4 (`estudio_caixa`, `estudio_pedido`, `estudio_responder`, `estudio_encaminhar`, `estudio_anexo`) + **CV-2** (responder e encaminhar só para o papel `joana`) | D1 `916b55f` (patch e `joana-estudio-d4/mcp/joana-estudio.ts` do D4 `9835cf8`, arquivo idêntico) | `implantacao-v17/mcp-estudio-wrapper-v17.ts` + `SHA256SUMS-V17` (16 módulos) + `conferir-v17.sh` |
| SQL do B9 (só leitura, só service_role) | D1 | `supabase/pts_hml_v17_avisos.sql` · volta `procedimentos/v17_avisos_volta.sql` |
| Canal `estudio_joana/4`, guarda do Motor, bucket, cadastro assinado, encerramento | D4 `9835cf8` | `joana-estudio-d4/pacote-1a-utilizacao/` |
| Função `estudio-joana` (anfitrião + rota) e encaixe da tela | D8 `3589450` | `estudio-integrado/canal-d4/implantacao/` |
| Tela (SOL com a bolha da Joana) | D7 `claude/d7-joana-estudio` | `index.html` do D7, `data-ligado` |

## Ordem (cada passo só depois do anterior conferido)
| # | Quem | Passo | Conferir |
|---|---|---|---|
| 0 | D3 | parecer do delta v16 → v17 (`5e13325..916b55f`: B9, patch do D4, tipagem, CV-2). Resolve o impedimento 8 do parecer D3 da conversa real | parecer |
| 0a | ★ Renato | tirar o C-4 do roteiro do D4 neste teste (resposta **pelo MCP**) | decisão registrada |
| 1 | ★ Renato + D4 | passos 0–4 do D4: conferência, guarda do Motor, SQL `estudio_joana/4`, D7 publica a tela de assinatura, bucket privado `estudio-joana`, projeto `teste`, cadastro assinado do Renato | fumaças A e B do D4 |
| 2 | ★ Renato | `supabase/pts_hml_v17_avisos.sql` | `has_function_privilege`: só service_role executa `pts_central_avisos` |
| 3 | D1 | `bash conferir-v17.sh SHA256SUMS-V17 916b55facd3a19de0a9e8828d993780d8db20876` **antes** de publicar | 16/16 |
| 4 | ★ Renato | publicar `mcp-estudio` com o conteúdo de `mcp-estudio-wrapper-v17.ts` (mesmas configurações da v16) | saúde 200; sem login 401; `tools/list` = **39**, com as 6 novas |
| 5 | ★ Renato / Joana | reconectar o conector da Joana (lista nova); `mcp_acessos` ativo para ela | uma chamada a `estudio_caixa` no `mcp_log` |
| 6 | ★ Renato + D8 | publicar a função `estudio-joana` (wrapper do D8 no commit conferido) | `GET /estudio/v1/pedidos` do Renato 200; outro login 403 |
| 7 | ★ Renato + D7 | merge da tela do D7 com `data-ligado="1"` (não aplicar também o patch do D8 por cima) | selo "Joana · resposta agendada" |
| 8 | Renato e Joana | teste assistido do D8 (`TESTE-ASSISTIDO-PONTA-A-PONTA.md` §4, 9 passos), com hora combinada | bolha "JOANA · COORDENAÇÃO · DEM-…" uma vez; Motor 0; `06-conferir-encerramento.sql` ok |

## Volta (ordem inversa, cada passo independente)
1. Tela: `data-ligado="0"`.
2. Apagar a função `estudio-joana`.
3. ★ MCP: publicar `mcp-estudio-wrapper-v16.ts` (v16 `5e13325`, a versão no ar hoje).
4. `procedimentos/v17_avisos_volta.sql`.
5. Banco do canal: volta do D4 (`07-volta-completa.sql`). A guarda do Motor **fica**.

## Provas do D1 (laboratório, dados fictícios)
- `deno check` do `index.ts` v17: **0 erros** (os 7 do `ok()` e o do patch resolvidos, só tipos).
- Teste integrado ponta a ponta com o `index.ts` **real** em Deno, RPC no Postgres descartável (cadeia oficial + v16 + B9 + `estudio_joana/4` + cadastro assinado fictício):
  - `tools/list` = 39;
  - envio pela tela com dois toques = 1 pedido;
  - `central_avisos` sem texto livre;
  - `estudio_caixa` mostra o pedido; `estudio_pedido` mostra o texto;
  - `estudio_responder` 2× = 1 resposta;
  - a tela mostra a resposta 1×;
  - a resposta do Renato aparece na caixa;
  - protocolo inexistente ou inválido é recusado;
  - Motor 0 e cadeia ok.
- Suítes do D4 sobre v16 + B9: 214/214.

## Limites
- Não provado aqui: OAuth/ChatGPT real e a Supabase real. Isso só acontece no teste assistido.
- A resposta é assíncrona: a Joana consulta a caixa quando é chamada.

## Atualização 916b55f (D1, 20/12 noite)
- **Impedimento 8 (D3):** resolvido. O commit tem o `index.ts` com o patch **e** a pasta `joana-estudio-d4/mcp/` (byte a byte do D4 `9835cf8`).
- **CV-2:** `estudio_responder` e `estudio_encaminhar` exigem o papel `joana` em `mcp_acessos`, conferido antes de qualquer chamada ao canal. Prova com o `index.ts` real: papel `renato` → recusado, **0** chamadas de escrita; leitura (`estudio_caixa`) continua. O arquivo do D4 não foi tocado.
- **Versão do D4:** a 1ª conversa usa o **v4** (`9835cf8`), que é a base da validação do D3, do pacote do D8 (`33cc0d2`, wrapper `360bc6a`) e do roteiro do D4. O teste integrado passa igual sobre o SQL **v5** (`4040970`). Com a v5, para usar a guarda do Maestro em demandas visuais (DV-…), trocar o `joana-estudio.ts` pelo da v5 em novo commit do D1.
- **SOL v15:** o MCP não toca na SOL. A conversa passa pela rota e pelo banco do D4. O D8 provou 13/13 com a SOL v15 + D4 v4 + D8 `3589450`.
- **`deno check`:** 0 erros. **Manifesto:** 16 módulos. **Wrapper:** `916b55f`.
