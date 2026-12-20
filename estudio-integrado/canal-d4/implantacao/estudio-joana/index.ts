// D8 · Demanda nº 20 · PASSO 5 do ROTEIRO v4 do D4 — entrada da função `estudio-joana` do Estúdio. NÃO IMPLANTADA.
// Implantar é decisão do Renato, depois dos passos 0–4 do D4 (guarda, SQL v4, tela de assinatura, bucket privado, cadastro assinado).
// A rota e a conferência do cadastro são as do D4 @9835cf8, importadas SEM mudança e fixadas pelo commit.
// Segredos usados: só SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (já existentes na plataforma). Nenhuma chave de IA; nenhum caminho ao Motor.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";   // CV-3 (D3 6e8fb16): versão fixa, a mesma das funções pts-hml, mcp-estudio e estudio-painel já no ar
import { rotaEstudioJoana } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/9835cf80c6c66ac1cfc275631ca2674e08529781/joana-estudio-d4/rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/9835cf80c6c66ac1cfc275631ca2674e08529781/joana-estudio-d4/rota/conferir-cadastro.ts";
import { criarServico } from "./servico.mjs";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const servir = criarServico({
  sb, rota: rotaEstudioJoana, criarConferenciaCadastro,          // chave = CHAVE_RENATO (padrão do D4, fixada no código)
  origens: ["https://rf-sistemas.github.io"], bucket: "estudio-joana", exigirOperador: true,
  registrar: (r: unknown) => console.log(JSON.stringify(r)),     // quando, pessoa, método, caminho, status — sem corpo, sem token
});
Deno.serve((req: Request) => servir(req));
