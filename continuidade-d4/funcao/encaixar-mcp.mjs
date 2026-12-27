// O painel passa a exigir identidade. O mcp-estudio (v31, 34c6b67) já manda o login na busca e na memória; aqui passa a mandar também no painel. UMA linha.
// O arquivo é protocolo/joana-integral/v18/mcp-estudio-v31/index.ts do commit 34c6b67, NÃO o index.ts publicado: este só importa o v31 por commit. Já aplicado em 284a471; a entrada que aponta para lá é mcp-estudio-entrada.ts.
//   node encaixar-mcp.mjs <v31/index.ts> <destino>
import fs from "node:fs"; const [de, para] = process.argv.slice(2), A = 'admin.rpc("joana_integral_painel", { op, p })', t = fs.readFileSync(de, "utf8");
if (t.split(A).length !== 2) { console.error("PARAR: âncora ausente ou repetida"); process.exit(4); } fs.writeFileSync(para, t.replace(A, 'admin.rpc("joana_integral_painel", { op, p: { ...p, login_mcp: uid } })')); console.log("ok");
