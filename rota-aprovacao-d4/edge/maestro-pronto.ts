// D4 · I-2 — GET /pts/v1/maestro/pronto. PROPOSTA, NÃO IMPLANTADA. Só leitura, com o login do Renato.
// Responde se a nova aprovação pode ser exigida: banco instalado, credencial do GitHub lendo os repositórios necessários e chave da passkey fixada.
// Funciona ANTES do passo 08 do pacote: é por ela que se confere a rota e a credencial antes de o banco passar a recusar o caminho antigo.
// deno-lint-ignore-file no-explicit-any
import { leitorGitHub, Recusa } from "./decisao-maestro.ts";
/** entregas do Estúdio e pareceres do D3: sem os dois, nenhuma decisão passa */
export const NECESSARIOS = ["rf-sistemas/solutions-estudio", "rf-sistemas/solutions-tests"];
type Dep = { fetch: typeof fetch; token: string | undefined; versao: string; login: (r: Request) => Promise<any>; chaveFixada: () => Promise<any>; chamar: (op: string, p: Record<string, unknown>) => Promise<any> };

export async function rotaPronto(req: Request, d: Dep): Promise<{ status: number; corpo: any; emissor?: string; erro?: string; resposta?: Response }> {
  if (req.method !== "GET") return { status: 405, corpo: { erro: "método não aceito" }, erro: "método" };
  const lg = await d.login(req); if ("recusa" in lg) return { status: lg.recusa.status, corpo: null, resposta: lg.recusa, erro: lg.erro, emissor: lg.emissor };
  let vence: string | null = null;
  const comPrazo = (async (u: string, o: RequestInit) => { const r = await d.fetch(u, o); vence ??= r.headers.get("github-authentication-token-expiration"); return r; }) as typeof fetch;
  const gh = leitorGitHub(comPrazo, d.token), repositorios: Record<string, string> = {};
  // uma leitura por repositório, do mesmo tipo que a decisão usa: a referência do main e a comparação dele com ele mesmo (as duas pedem Contents: read)
  for (const r of NECESSARIOS) try { const s = await gh.ponta(r, "main"); repositorios[r] = !s ? "sem acesso (404)" : await gh.noMain(r, s) ? "lido" : "comparação sem resposta"; }
    catch (e) { repositorios[r] = e instanceof Recusa ? e.message : "sem resposta"; }
  let passkey = false; try { passkey = !!(await d.chaveFixada()); } catch { /* o GitHub não respondeu: não está pronto */ }
  // "situacao" de uma tarefa que não existe: não grava nada, e o erro de função ausente é inconfundível
  const e = await d.chamar("situacao", { tarefa: "TSK-00000000-000000" }), banco = !e ? "instalado" : e.code === "PGRST202" ? "não instalado (passo 08)" : "sem resposta";
  const credencial = NECESSARIOS.every((r) => repositorios[r] === "lido");
  return { status: 200, emissor: "humano:" + lg.humano, corpo: { versao: d.versao, pode_instalar_banco: credencial && passkey, pronto: credencial && passkey && banco === "instalado", banco, passkey_fixada: passkey, repositorios, credencial_vence: vence } };
}
