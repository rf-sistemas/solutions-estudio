# Solutions · Estúdio de Desenvolvimento (SOL)

Ambiente da RF Sistemas para desenvolver os sistemas dos clientes ao vivo. Só o operador usa.

- `index.html`: a tela (SOL vX, identificação nos 4 lugares)
- `supabase/schema.sql`: banco `solutions-estudio` (ref lxotkjkthjviuectamtl)
- `supabase/functions/estudio-motor`: Motor de IA Solutions. Segredos: ANTHROPIC_API_KEY e GITHUB_TOKEN

Trava: o Motor trabalha num ramo de rascunho (`estudio/pN`) e só vai para o main do cliente quando o operador aprova.
