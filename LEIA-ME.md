# Solutions · Estúdio de Desenvolvimento (SOL)

Ambiente da RF Sistemas para desenvolver os sistemas dos clientes ao vivo. Só o operador usa.

- `index.html`: a tela (SOL vX, identificação nos 4 lugares)
- `supabase/schema.sql`: banco `solutions-estudio` (ref lxotkjkthjviuectamtl)
- `supabase/functions/estudio-motor`: Motor de IA Solutions. Segredos: ANTHROPIC_API_KEY e GITHUB_TOKEN

Trava: o Motor trabalha num ramo de rascunho (`estudio/pN`) e só vai para o main do cliente quando o operador aprova.

## MCP da Joana (OD 001, 12/12/2026)
- `supabase/functions/mcp-estudio`: servidor MCP do Estúdio para a Joana (ChatGPT). Login OAuth do Supabase, só quem está em `mcp_acessos`, 60 chamadas/hora, tudo em `mcp_log`.
- `supabase/mcp_joana.sql`: tabelas novas (demandas, regras, auditorias, testes, infra_itens, documentos, mcp_*). Nenhuma tabela do Motor foi alterada.
- `oauth-consent.html`: tela onde o operador autoriza a conexão da Joana.
