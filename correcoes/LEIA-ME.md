# Correções preparadas — OD 001 (12/12/2026)

**Nada daqui foi aplicado.** Cada item só entra com o OK do Renato, um de cada vez, com a reversão pronta.

| Achado | Nível | O que está pronto | Risco de aplicar |
|---|---|---|---|
| SOL-01 versão do MR | crítico | `sol01_alinhar_versao_mr.sql` (1 linha) + no Motor: a versão nova passa a ser lida do próprio arquivo publicado (`rf-versao`), e não só do cadastro | Muito baixo |
| SOL-05 supabase-js solto | alto | no Motor: `npm:@supabase/supabase-js@2.49.4` (a mesma do MCP) | Baixo — testar abrir o Estúdio e um pedido |
| SOL-02 repositório público | alto | plano no PDF (privado + Pages pago, ou Motor em repositório privado separado) | Depende da opção |
| SOL-04 sem backup | alto | reaproveitar o mr-backup (Fase 0 do MR) apontando para o banco do Estúdio | Baixo |
| SOL-03 sem homologação | alto | plano no PDF (ramo de rascunho + checagens automáticas antes do "Aprovar") | Médio — muda o fluxo do Motor |
| SOL-07 alerta de gasto | médio | `sol07_alerta_gasto.sql` (exige pg_cron) | Baixo |

As mudanças do Motor estão no ramo `correcoes/od001` (arquivo `supabase/functions/estudio-motor/index.ts`). O Motor no ar continua no commit 97382be até a aprovação.
