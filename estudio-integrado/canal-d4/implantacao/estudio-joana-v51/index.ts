// D8 · Demanda nº 20 · ATUALIZAÇÃO da função `estudio-joana` para o canal D4 v5.1 (fe1f0a3). NÃO IMPLANTADA.
// Diferença para a v4 no ar (360bc6a): só a rota e a conferência do cadastro do D4 passam de 9835cf8 para fe1f0a3 (uma conversa por demanda
// visual, rota /estudio/v1/aprovacoes do C-2 SEM a chave do servidor = 503, cadastro de revisor visual conferido pela passkey). O serviço e o
// anfitrião do D8 são os MESMOS (../estudio-joana/servico.mjs, ../../anfitriao-rota.mjs).
// ORDEM OBRIGATÓRIA: só depois do SQL v5.1 do D4. Sobre o banco v4 esta versão responde 503 a tudo (falha fechada: "banco fora do contrato").
import { createClient } from "npm:@supabase/supabase-js@2.49.4";   // CV-3: versão fixa
import { rotaEstudioJoana } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/fe1f0a3987fb3cda5053705fca0948d6482d612f/joana-estudio-d4/rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/fe1f0a3987fb3cda5053705fca0948d6482d612f/joana-estudio-d4/rota/conferir-cadastro.ts";
import { criarServico } from "../estudio-joana/servico.mjs";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const servir = criarServico({
  sb, rota: rotaEstudioJoana, criarConferenciaCadastro,          // chave = CHAVE_RENATO (padrão do D4, fixada no código)
  origens: ["https://rf-sistemas.github.io"], bucket: "estudio-joana", exigirOperador: true,
  registrar: (r: unknown) => console.log(JSON.stringify(r)),     // quando, pessoa, método, caminho, status — sem corpo, sem token
});
Deno.serve((req: Request) => servir(req));
