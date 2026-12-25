// Gera a v30 a partir da v29 (2229d99, código 5a8cf35) com troca de texto EXATA: cada trecho tem de aparecer uma vez só (senão para).
// node validade-pos-janela/implantacao/gerar-v30.mjs        (escreve protocolo/joana-integral/v18/mcp-estudio-v30/{index.ts,limite.ts,validade.ts,janela-leitura.ts})
// v30.1 (VJ-2 do D3, ORD-20261225-XUFV75BE): emissão e consulta (central_janela) usam a MESMA conta de validade, em ../mcp/validade.ts.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs"; import { execFileSync } from "node:child_process";
const R = new URL("../..", import.meta.url).pathname, DE = R + "protocolo/joana-integral/v18/mcp-estudio-v29/", PARA = R + "protocolo/joana-integral/v18/mcp-estudio-v30/";
const BASE = "916b55facd3a19de0a9e8828d993780d8db20876", LEITURA = "supabase/functions/mcp-estudio-v21/janela-leitura.ts";   // o arquivo que a v29 importa
let s = readFileSync(DE + "index.ts", "utf8");
const trocar = (de, para) => { const n = s.split(de).length - 1; if (n !== 1) throw new Error(`trecho achado ${n} vezes: ${de.slice(0, 80)}`); s = s.replace(de, () => para); };
trocar("// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF)",
  "// mcp-estudio v30.1 (D1, 25/12/2026): v29 (2229d99) + validade das ordens novas = fim da janela + 2 h (prazo para concluir), limitada pela delegação vigente.\n" +
  "// GERADO por validade-pos-janela/implantacao/gerar-v30.mjs: não editar à mão. Precisa da P-1 (96d00c1) e de validade-pos-janela/sql/validade.sql no banco. PROPOSTA, NÃO IMPLANTADA.\n" +
  "// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF)");
trocar('const VERSAO = "mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre',
  'const VERSAO = "mcp-estudio v30.1 (D1: v29 + validade até 2 h depois da janela) sobre mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre');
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
      const ab = jn?.aberta; if (ab?.agentes && campos.para in ab.agentes && new Date(ab.fim) > agora) expira = new Date(aposJanela(Date.parse(ab.fim)));
    }
    expira = new Date(limitar(expira.getTime(), agora.getTime(), maxDelegado(await contexto())));`);
trocar(`import { resumoJanela, abertasDaFila } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/${BASE}/${LEITURA}";`,
  'import { resumoJanela, abertasDaFila } from "./janela-leitura.ts";   // v30.1: a do 916b55f + validade depois da janela (VJ-2)\nimport { aposJanela, limitar, maxDelegado, prazoDaJanela } from "./validade.ts";');
trocar(`      return protegerResumoJanela(resumoJanela(sit, lj, ab, new Date(), { agente: a.agente, tarefa: a.tarefa, finalidade: a.finalidade }));`,
`      // v30.1: a mesma validade da emissão. Sem conseguir ler a delegação, vale o fim da janela (como na v29): nunca promete a mais.
      const prazo = prazoDaJanela(sit?.aberta?.fim, await contexto().catch(() => null));
      return protegerResumoJanela(resumoJanela(sit, lj, ab, new Date(), { agente: a.agente, tarefa: a.tarefa, finalidade: a.finalidade }, prazo));`);
trocar('"só sem janela aberta; com janela aberta para o agente a validade é o fim da janela"',
  '"só sem janela aberta; com janela aberta para o agente a validade é o fim da janela + 2 h (prazo para concluir; acionar só com janela aberta)"');
mkdirSync(PARA, { recursive: true }); writeFileSync(PARA + "index.ts", s); copyFileSync(DE + "limite.ts", PARA + "limite.ts");
copyFileSync(R + "validade-pos-janela/mcp/validade.ts", PARA + "validade.ts");
// a leitura da janela da v29 (916b55f), com a validade vinda de fora; sem "prazo", a conta é a de antes
const git = (...a) => execFileSync("git", ["-C", R, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); try { git("cat-file", "-e", BASE); } catch { git("fetch", "-q", "origin", BASE); }
s = git("show", `${BASE}:${LEITURA}`);
s = `// GERADO de ${LEITURA} (${BASE.slice(0, 7)}) por validade-pos-janela/implantacao/gerar-v30.mjs: só muda a conta da validade (VJ-2). Não editar à mão.\n` + s;
trocar("agora: Date, pergunta: Pergunta = {}) {", "agora: Date, pergunta: Pergunta = {}, prazo?: ((em: number) => number) | null) {");
trocar("vigente = fim !== null && fim > t;", "vigente = fim !== null && fim > t;\n  const util = (em: number) => (prazo ? prazo(em) : fim!) - em >= validadeMin * 60000;   // v30.1: a ordem emitida em `em` nasceria com a validade mínima?");
trocar("aceita_ordem_nova: vigente && fim! - t >= validadeMin * 60000,", "aceita_ordem_nova: vigente && util(t),");
trocar('if (naJanela && fim! - t < validadeMin * 60000) tem.add("validade");', 'if (naJanela && !util(t)) tem.add("validade");');
trocar("fim === null || proximo > fim - validadeMin * 60000)", "fim === null || proximo >= fim || !util(proximo))");
trocar("// só libera depois do fim útil da janela", "// só libera com a janela já fechada, ou sem a validade mínima");
writeFileSync(PARA + "janela-leitura.ts", s);
console.log("v30 gerada");
