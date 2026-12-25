// Gera a v30 a partir da v29 (2229d99, código 5a8cf35) com troca de texto EXATA: cada trecho tem de aparecer uma vez só (senão para).
// node validade-pos-janela/implantacao/gerar-v30.mjs        (escreve protocolo/joana-integral/v18/mcp-estudio-v30/{index.ts,limite.ts})
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
const R = new URL("../..", import.meta.url).pathname, DE = R + "protocolo/joana-integral/v18/mcp-estudio-v29/", PARA = R + "protocolo/joana-integral/v18/mcp-estudio-v30/";
let s = readFileSync(DE + "index.ts", "utf8");
const trocar = (de, para) => { const n = s.split(de).length - 1; if (n !== 1) throw new Error(`trecho achado ${n} vezes: ${de.slice(0, 80)}`); s = s.replace(de, () => para); };
trocar("// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF)",
  "// mcp-estudio v30 (D1, 25/12/2026): v29 (2229d99) + validade das ordens novas = fim da janela + 2 h (prazo para concluir), limitada pela delegação vigente.\n" +
  "// GERADO por validade-pos-janela/implantacao/gerar-v30.mjs: não editar à mão. Precisa de validade-pos-janela/sql/validade.sql no banco. PROPOSTA, NÃO IMPLANTADA.\n" +
  "// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF)");
trocar('const VERSAO = "mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre',
  'const VERSAO = "mcp-estudio v30 (D1: v29 + validade até 2 h depois da janela) sobre mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre');
trocar(`    // v5.10 C3: com janela aberta para o agente, a validade é o FIM DA JANELA (≤ 12 h assinadas pelo Renato), nunca menos
    let expira = new Date(agora.getTime() + horas * 3600e3);
    if (campos.para) {
      const { data: jn } = await admin.rpc("pts_central_janela", { op: "situacao", p: {} });
      const ab = jn?.aberta; if (ab?.agentes && campos.para in ab.agentes && new Date(ab.fim) > agora) expira = new Date(ab.fim);
    }`,
`    // v5.10 C3: com janela aberta para o agente, a validade é o FIM DA JANELA, nunca menos.
    // v30: + PRAZO_APOS_JANELA (2 h) para a sessão em curso concluir depois que a janela fecha. Acionar continua exigindo janela aberta
    // (o banco confere). Nunca passa da validade máxima da delegação vigente (lida do mesmo arquivo que confere a ordem logo abaixo).
    let expira = new Date(agora.getTime() + horas * 3600e3);
    if (campos.para) {
      const { data: jn } = await admin.rpc("pts_central_janela", { op: "situacao", p: {} });
      const ab = jn?.aberta; if (ab?.agentes && campos.para in ab.agentes && new Date(ab.fim) > agora) expira = new Date(Date.parse(ab.fim) + PRAZO_APOS_JANELA_MS);
    }
    const maxDeleg = Number((await contexto())?.arquivo?.delegacoes?.joana?.validade_max_horas);
    if (maxDeleg > 0 && expira.getTime() - agora.getTime() > maxDeleg * 3600e3) expira = new Date(agora.getTime() + maxDeleg * 3600e3);`);
trocar('const VERSAO_BASE =', 'const PRAZO_APOS_JANELA_MS = 2 * 3600e3;   // v30: prazo depois do fim da janela para concluir (não para acionar)\nconst VERSAO_BASE =');
trocar('"só sem janela aberta; com janela aberta para o agente a validade é o fim da janela"',
  '"só sem janela aberta; com janela aberta para o agente a validade é o fim da janela + 2 h (prazo para concluir; acionar só com janela aberta)"');
mkdirSync(PARA, { recursive: true }); writeFileSync(PARA + "index.ts", s); copyFileSync(DE + "limite.ts", PARA + "limite.ts");
console.log("v30 gerada");
