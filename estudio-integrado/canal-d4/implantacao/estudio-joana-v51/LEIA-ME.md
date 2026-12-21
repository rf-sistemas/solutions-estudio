# Atualização da função estudio-joana para o canal D4 v5.1 (fe1f0a3)

**Não implantada.** O wrapper está fixado no commit `441004e…`. A diferença para a v4 no ar (`360bc6a`) é só a rota e a conferência do cadastro do D4, que passam de `9835cf8` para `fe1f0a3`. O serviço e o anfitrião do D8 não mudam. A função continua com supabase-js 2.49.4 e sem segredo novo.

## Compatibilidade (laboratório: Postgres 16 descartável, dados fictícios)
| Combinação | Resultado | Leitura |
|---|---|---|
| Função v4 (no ar) sobre o SQL v4 (no ar) | 16/16 | situação de hoje |
| **Função v4 (no ar) sobre o SQL v5.1** | função ok (C01–C07, C13–C16) | o SQL v5.1 pode entrar **sem** mexer na função |
| ↳ o mesmo, com o MCP no ar (módulo do D4 9835cf8, sem `login_mcp`) | **`estudio_responder` recusado**: "só o login próprio da Joana responde como coordenação" | **o MCP precisa subir junto com o SQL v5.1** (D1: módulo do D4 fe1f0a3 + `loginMcp: uid`) |
| Função v5.1 sobre o SQL v5.1 | 16/16; ensaio no Deno pelo wrapper: tudo PASS | o pacote funciona |
| Função v5.1 sobre o SQL v4 | **503 em tudo** ("banco fora do contrato") | falha fechada: **nunca** atualizar a função antes do SQL |
| Cadastro real do Renato (linha do HML) na conferência v5.1 | com o banco v5.1 (`revisores: []`): aceito. Com o banco v4: 503 | confirma a ordem |

## Quando atualizar
Só é **preciso** atualizar quando a tela passar a usar algo da v5.1: uma conversa por demanda visual (`demanda_visual`, `revisao_visual`) ou a rota `/estudio/v1/aprovacoes` (C-2). A rota da v4 recusa esses campos com 422. Enquanto a tela for a do 1º teste, a função da v4 serve, inclusive sobre o SQL v5.1.

## Ordem (ROTEIRO-V5 do D4, com a parte do D8)
1. **Renato:** passos 0–2 do D4.
   - `00-conferir-antes-v5.sql`, que precisa ter um login de papel `joana`. Já existe no HML (`mcp_acessos`).
   - Depois o SQL v5.1 numa transação e `02-conferir-depois-v5.sql`.
2. **D1 com o Renato, no mesmo momento:** MCP com `joana-estudio.ts` do fe1f0a3 e `loginMcp: uid`. Sem isso, as respostas da Joana são recusadas.
3. **D3:** parecer sobre `441004e`.
4. **Renato:** `bash conferir-pacote.sh --rede`, depois `bash implantar.sh <ref>` (simulação) e `bash implantar.sh <ref> --confirmo`.
5. `bash ../estudio-joana/fumaca.sh` (F1–F8). Com a sessão do Renato, `POST /estudio/v1/aprovacoes` deve dar **503**: o C-2 está desligado e nada é gravado.

**Volta:** reimplantar o wrapper da v4 (`../estudio-joana/implantar.sh <ref> --confirmo`). Ele funciona sobre o SQL v5.1. Se o SQL também voltar (passo 4 do D4), a função **tem** de estar na v4 antes.
