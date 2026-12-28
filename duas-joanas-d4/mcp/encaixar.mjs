// Gera mcp/index.ts (v32) a partir da v31 no ar (commit 284a471): os imports relativos viram endereços fixos daquele commit e entram sete trechos do vínculo. Âncora ausente ou repetida = PARAR.
//   git show 284a471:protocolo/joana-integral/v18/mcp-estudio-v31/index.ts > /tmp/v31.ts && node encaixar.mjs /tmp/v31.ts index.ts
import fs from "node:fs"; const [de, para] = process.argv.slice(2), R = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/"; let t = fs.readFileSync(de, "utf8");
const parar = (m) => { console.error("PARAR: " + m); process.exit(4); }, troca = (a, b) => { if (t.split(a).length !== 2) parar("âncora: " + a.slice(0, 80)); t = t.replace(a, () => b); };
t = t.replace(/from "(\.\.?\/[^"]+)"/g, (_, r) => `from "${new URL(r, R + "protocolo/joana-integral/v18/mcp-estudio-v31/index.ts").href}"`); if (/from "\.\.?\//.test(t)) parar("sobrou import relativo");
troca('const VERSAO = "', 'const VERSAO = "mcp-estudio v32 (D4: v31 + assuntos das duas Joanas) sobre ');
troca('import { registrarOperacional } from', 'import { lerAssunto, chaveAssunto, registrarAssunto, lerAssuntos, registrarFerramentasAssunto, COMO_ASSUNTO } from "./assuntos.ts";   // v32 (D4): os assuntos das duas Joanas\nimport { registrarOperacional } from');
troca('  const portaPainel = async', '  const portaVinculo = async (op: string, p: Record<string, unknown>) => ok(await admin.rpc("joana_vinculo", { op, p: { ...p, login_mcp: uid } }) as any);   // v32 (D4)\n  const portaPainel = async');
troca('como_buscar: COMO_BUSCAR }', 'como_buscar: COMO_BUSCAR, como_registrar_assunto: COMO_ASSUNTO }');
troca('      const b = chave ? interpretar(chave) : null;', '      const as = chaveAssunto(chave); if (as) return lerAssuntos(portaVinculo, as);   // v32 (D4): só com a marca [assunto]\n      const b = chave ? interpretar(chave) : null;');
troca('      const rota = rotear(a);', '      const as = lerAssunto(a); if (as) return registrarAssunto(portaVinculo, as);   // v32 (D4): só com a marca [assunto] no título\n      const rota = rotear(a);');
troca('  registrarBusca(reg as any, z, portaBusca);', '  registrarFerramentasAssunto(reg as any, z, portaVinculo);   // v32 (D4): aparecem quando o plugin for atualizado\n  registrarBusca(reg as any, z, portaBusca);');
fs.writeFileSync(para, t); console.log("ok");
