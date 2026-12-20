// ENSAIO (não é implantado): a MESMA montagem do index.ts definitivo, com uma única diferença — a chave do cadastro é a passkey FICTÍCIA
// de teste do D4 (a do laboratório), para o caminho 200 poder ser exercitado com o banco descartável. Tudo o mais (supabase-js 2.49.4,
// servico.mjs, anfitrião, rota e conferência do D4 @9835cf8 baixadas do GitHub) é idêntico.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { rotaEstudioJoana } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/9835cf80c6c66ac1cfc275631ca2674e08529781/joana-estudio-d4/rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/9835cf80c6c66ac1cfc275631ca2674e08529781/joana-estudio-d4/rota/conferir-cadastro.ts";
import { criarServico } from "../estudio-joana/servico.mjs";
const CHAVE_TESTE_D4 = JSON.parse(Deno.env.get("CHAVE_ENSAIO")!);
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const servir = criarServico({ sb, rota: rotaEstudioJoana, criarConferenciaCadastro, chave: CHAVE_TESTE_D4, origens: ["https://rf-sistemas.github.io"], bucket: "estudio-joana", exigirOperador: true });
Deno.serve({ port: Number(Deno.env.get("PORTA")), onListen: () => console.log("pronta") }, (req: Request) => servir(req));
