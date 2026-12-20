// D4 · Demanda nº 20 · segurança final do canal (v4) — B-1 do parecer D3 966e5eb: o cadastro individual (estudio_joana.acessos) só vale
// com a PASSKEY do Renato. O banco guarda o corpo "ESTUDIO-CADASTRO/1 acesso <projeto> <pessoa> <papel> <em>" e a assinatura WebAuthn e
// confere que o desafio é o SHA-256 do corpo; a assinatura ECDSA em si é conferida AQUI, com a chave pública FIXADA (a mesma da guarda do
// Motor) e o núcleo único custodia/ordens-core.mjs. Uma linha gravada por fora (service_role/SQL) sem a passkey suspende o acesso da
// pessoa inteira (falha fechada), em vez de valer em silêncio. Fica fora da rota para a rota continuar sem nenhum import.
import { conferirPasskey } from "../../custodia/ordens-core.mjs";
import { CHAVE_RENATO, type Chave } from "../motor/guarda-motor.ts";
import type { ConferenciaCadastro, Rpc } from "./estudio-joana.ts";

export const CONTRATO_CADASTRO = "estudio_joana/4";
const RE_ACESSO = /^ESTUDIO-CADASTRO\/1 acesso ([a-z0-9-]{1,40}) ([0-9a-f-]{36}) (dono|coordenacao|desenvolvimento|teste|leitura) (\S+)$/;
// v5 · C-2: o cadastro de REVISOR VISUAL (quem decide nas demandas visuais) também só vale com a passkey conferida aqui
const RE_REVISOR = /^ESTUDIO-CADASTRO\/1 revisor ([a-z0-9-]{1,40}) ([0-9a-f-]{36}) (\S+)$/;

export function criarConferenciaCadastro(rpc: Rpc, chave: Chave = CHAVE_RENATO): ConferenciaCadastro {
  return async (pessoa: string) => {
    let r: any = null;
    try { r = await rpc("cadastro_para_conferir", { solicitante: pessoa }); } catch { r = null; }
    if (!r || r.status !== 200 || r.contrato !== CONTRATO_CADASTRO || !Array.isArray(r.acessos) || !Array.isArray(r.revisores))
      return { status: 503, erro: "não foi possível conferir o cadastro (banco fora do contrato " + CONTRATO_CADASTRO + "); nada foi feito" };
    for (const a of r.acessos) {
      const m = RE_ACESSO.exec(String(a?.corpo ?? ""));
      if (!m || m[1] !== a.projeto || m[2] !== pessoa || m[3] !== a.papel)
        return { status: 403, erro: "cadastro do projeto " + String(a?.projeto ?? "?").slice(0, 40) + " sem corpo assinado válido; acesso suspenso até o Renato refazer com a passkey" };
      const motivo = await conferirPasskey(chave, a.corpo, a.assinatura);
      if (motivo !== null) return { status: 403, erro: "cadastro do projeto " + a.projeto + " sem passkey válida do Renato (" + motivo + "); acesso suspenso" };
    }
    for (const a of r.revisores) {
      const m = RE_REVISOR.exec(String(a?.corpo ?? ""));
      if (!m || m[1] !== a.projeto || m[2] !== pessoa)
        return { status: 403, erro: "revisor visual do projeto " + String(a?.projeto ?? "?").slice(0, 40) + " sem corpo assinado válido; acesso suspenso até o Renato refazer com a passkey" };
      const motivo = await conferirPasskey(chave, a.corpo, a.assinatura);
      if (motivo !== null) return { status: 403, erro: "revisor visual do projeto " + a.projeto + " sem passkey válida do Renato (" + motivo + "); acesso suspenso" };
    }
    return null;
  };
}
