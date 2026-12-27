// O painel passa a exigir identidade. O mcp-estudio (v31, 34c6b67) já manda o login na busca e na memória; aqui passa a mandar também no painel. UMA linha.
//   node encaixar-mcp.mjs <index.ts publicado> <destino>
import fs from "node:fs"; const [de, para] = process.argv.slice(2), A = 'admin.rpc("joana_integral_painel", { op, p })', t = fs.readFileSync(de, "utf8");
if (t.split(A).length !== 2) { console.error("PARAR: âncora ausente ou repetida"); process.exit(4); } fs.writeFileSync(para, t.replace(A, 'admin.rpc("joana_integral_painel", { op, p: { ...p, login_mcp: uid } })')); console.log("ok");
