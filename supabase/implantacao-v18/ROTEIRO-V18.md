# MCP v18 + SQL v5.1 do D4 · implantação coordenada no HML (D1, 21/12/2026)

**Nada foi implantado.** ★ = ato do Renato. O D3 confere cada passo. Achado de origem: **V51-1 (ALTO)**, parecer D3 `PARECER-D3-V51-fe1f0a3.md`.

## O que é a v18
- **Base:** v17 `916b55f` (no ar hoje), com as mesmas **39 ferramentas**.
- **`joana-estudio-d4/mcp/joana-estudio.ts`:** o do D4 `fe1f0a3`, byte a byte (blob `70014f3`).
- **`loginMcp: uid` no `montar`:** `responder`, `guarda_maestro` e `vincular` levam o login da sessão (V51-1).
- **V51-3:** a trava do próprio MCP passa a exigir papel `joana` **e** `ativo`, como o banco v5.1.
- **Código:** `claude/d1-mcp-v18` @ `7c96183`. `deno check` sem erros. Manifesto `SHA256SUMS-V18` (16 módulos).

## Matriz de compatibilidade (index.ts REAL em Deno, base do próprio D4, cadastro e logins fictícios)
| MCP × SQL | resposta da Joana | encaminhamento da Joana | recusa de autorização deixa tarefa no PTS? |
|---|---|---|---|
| **v18 × v5.1** (alvo) | ok, aparece 1× na tela | ok: 1 tarefa, ligada; 2ª chamada = `ja_encaminhado` | **não**: trava do MCP (T-3) e trava do banco (T-4, MCP contornado) antes de criar |
| **v18 × v4** (estado intermediário) | ok | indisponível, **falha fechada** ("operação desconhecida"), nenhuma tarefa | **não** |
| **v17 × v5.1** (proibido) | **quebra** (V51-1) | **cria a tarefa e só depois é recusado** (T-4: 1→2), e a 2ª chamada liga pelo A-1 (V51-2) | **sim** |

Em todas as linhas: cadeia ok, Motor 0, 39 ferramentas.

## Ordem segura (nunca passar por v17 × v5.1)
A recomendação do D3 é "SQL primeiro e MCP logo em seguida". Nessa ordem, a janela entre os dois passos é exatamente o estado **v17 × v5.1**. A ordem abaixo elimina essa janela. **O D3 deve confirmar.**

| # | Quem | Passo | Conferir |
|---|---|---|---|
| 0 | D3 | parecer do delta v17 → v18 (`916b55f..7c96183`) | parecer |
| 1 | D1 | `bash conferir-v18.sh SHA256SUMS-V18 7c961833feeb7e094055a9f9a7dfe387f48e88c6` antes de publicar | 16/16 |
| 2 | ★ Renato | publicar `mcp-estudio` com `mcp-estudio-wrapper-v18.ts` (mesmas configurações) | saúde 200, sem login 401, `tools/list` = 39. Com o SQL ainda v4, a Joana **responde normalmente**; encaminhar fica indisponível (sem tarefa) até o passo 4 |
| 3 | ★ Renato + D4 | `00-conferir-antes-v5.sql` (D4) | como no ROTEIRO-V5 |
| 4 | ★ Renato + D4 | SQL v5.1 do D4 (`fe1f0a3`, `psql -1`) e `02-conferir-depois-v5.sql` | `estudio_joana('versao')` com as aprovações v5 |
| 5 | Joana | 1 resposta e 1 encaminhamento num pedido de teste | ambos ok; `mcp_log` só com o login de papel `joana` |

**Entre 2 e 4, a Joana não fica sem responder.** Só o encaminhamento espera, e falha sem efeito colateral.

## Volta (ordem inversa: nunca passar por v17 × v5.1)
1. ★ SQL: volta v5.1 → v4 do D4 (`d4_joana_estudio_volta_v5_para_v4.sql`; o D3 provou as 25 funções com md5 iguais aos do HML).
2. ★ MCP: publicar `mcp-estudio-wrapper-v17.ts` (v17 `916b55f`).

Se só o passo 2 for revertido (MCP de volta à v17) com o SQL ainda v5.1, a Joana para de responder e o encaminhamento cria tarefa indevida. **Não fazer.**

## Fora do escopo
- O recebimento automático (`mcp-eventos-prova` v0.2) é outra função e outro schema, sem mudança aqui.
- V51-2 (caminho A-1, do D4) continua registrado. Com a v18, ele não é alcançado pela Joana, porque a guarda recusa antes de criar a tarefa.
