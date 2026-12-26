// O index.ts REAL no Node: endereços do GitHub no commit fixado → cópia local do mesmo commit; supabase-js → cliente que fala com o banco do teste.
import { registerHooks } from "node:module"; import { pathToFileURL } from "node:url";
const G = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/";
registerHooks({ resolve(s, c, n) {
  if (s.startsWith(G)) return { url: pathToFileURL(process.env.FONTE + "/" + s.slice(G.length)).href, shortCircuit: true };
  if (s.startsWith("npm:@supabase/supabase-js")) return { url: "data:text/javascript," + encodeURIComponent("export const createClient = () => ({ rpc: async (fn, a) => { try { return { data: await globalThis.__rpc(fn, a), error: null }; } catch (e) { return { data: null, error: { message: String(e.message) } }; } } });"), shortCircuit: true };
  return n(s, c); } });
