// Prontidão do D2, só leitura e sem rede: confere o que dá para ver NESTE checkout e lista o que só o Renato ou uma sessão assistida pode conferir.
//   node integracao-d2/laboratorio/prontidao.mjs [raiz]      0 = nada incoerente (pode haver passo por fazer) · 1 = incoerente: não seguir
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
const R = path.resolve(process.argv[2] || path.join(import.meta.dirname, "../..")), le = (f) => { try { return fs.readFileSync(path.join(R, f), "utf8"); } catch { return null; } }, json = (f) => { try { return JSON.parse(le(f)); } catch { return null; } };
const itens = [], item = (n, st, det = "") => itens.push({ n, st, det }), certo = (n, ok, det, ruim = "ERRO") => item(n, ok ? "certo" : ruim, ok ? "" : det);

const yml = le(".github/workflows/ponte-agentes.yml") || "", segredos = ["PTS_DEV1_TOKEN", "PTS_DEV1_HMAC", "PTS_D2_TOKEN", "PTS_D2_HMAC", "PONTE_RESERVAS_HMAC"].filter((s) => yml.split(`${s}: \${{ secrets.${s} }}`).length !== 2);
certo("workflow entrega os segredos do D1, do D2 e das reservas", !segredos.length, "falta ou repete: " + segredos.join(", "));
certo("workflow confere as reservas antes de subir", yml.includes("recursos.mjs conferir . && git push"), "o passo de push não chama recursos.mjs conferir");
certo("a ponte sela com o emissor da identidade", (le("ponte/v2/executar.mjs") || "").includes("emissor: c.emissor || c.agente"), "sem isso o registro recusa o D2");
const soma = (le("integracao-d2/SHA256SUMS") || "").trim().split("\n").filter(Boolean), fora = soma.filter((l) => { const [h, f] = l.split(/\s+/), base = fs.existsSync(path.join(R, "integracao-d2", f)) ? "integracao-d2/" + f : f; try { return crypto.createHash("sha256").update(fs.readFileSync(path.join(R, base))).digest("hex") !== h; } catch { return true; } });
certo("pacote do D2 igual ao que ele entregou", soma.length && !fora.length, "diferem: " + fora.map((l) => l.split(/\s+/)[1]).join(", "));
certo("SQL gerado igual ao gerador", spawnSync("python3", ["-I", path.join(R, "integracao-d2/sql/montar.py"), "--conferir"]).status === 0, "rode sql/montar.py --conferir");
certo("delegação da Joana inclui o D2", json("custodia/chaves-ordens.json")?.delegacoes?.joana?.para?.includes("desenvolvedor-2"), "o Renato precisa assinar nova delegação");

const id = json("ponte/v2/chaves/d2-rotina.json"), modo = json("ponte/v2/recursos-modo.json")?.modo, guias = ["dev1", "d2"].map((a) => [a, le(`docs/acionamento/${a}-rotina.md`) || ""]), semRegra = guias.filter(([, t]) => !t.includes("`reservar`")).map(([a]) => a + "-rotina.md");
if (!id) item("identidade d2-rotina na ponte", "por fazer", "ATIVAR.md passos 5 e 7 (chaves geradas pelo Renato)");
else { const ruins = Object.entries({ agente: "desenvolvedor-2", emissor: "d2-hml", identidade: "d2-rotina", segredos: "PTS_D2" }).filter(([k, v]) => id[k] !== v).map(([k]) => k); if (id.pedido_cifrado_obrigatorio !== true) ruins.push("pedido_cifrado_obrigatorio");
  try { const der = (k) => crypto.createPublicKey(k).export({ type: "spki", format: "der" }); if (crypto.createHash("sha256").update(Buffer.concat([der(id.assinatura_ed25519), der(id.cifra_x25519)])).digest("hex").slice(0, 32) !== id.impressao) ruins.push("impressao"); } catch { ruins.push("chaves públicas"); }
  if (/PRIVATE KEY/.test(JSON.stringify(id))) ruins.push("CHAVE PRIVADA NO ARQUIVO PÚBLICO"); certo("identidade d2-rotina na ponte", !ruins.length, "conferir: " + ruins.join(", ")); item("identidade ligada", id.ativa === true ? "certo" : "por fazer", id.ativa === true ? "" : "ativa=false"); }
if (!["desligado", "avisar", "exigir"].includes(modo)) item("reserva de recursos", "ERRO", "modo ausente ou desconhecido");
else if (modo === "desligado") item("reserva de recursos", "por fazer", "desligada; ligar em 'avisar' primeiro (RECURSOS.md)");
else certo(`reserva de recursos em '${modo}'`, !semRegra.length, `sem a regra "reservar" em ${semRegra.join(" e ")}: as conclusões ${modo === "exigir" ? "serão barradas" : "sairão com aviso"}`);

const FORA = ["GitHub, ambiente ponte: PTS_D2_TOKEN, PTS_D2_HMAC e PONTE_RESERVAS_HMAC (Renato)", "Supabase: PTS_HMAC_D2_HML, igual ao PTS_D2_HMAC; CENTRAL_FIRE_URL_DESENVOLVEDOR_2 e CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_2 (Renato)", "HML: sql/conferir.sql com 15 iguais, na hora de instalar (sessão assistida)", "Rotina do D2 criada com as duas PONTE_D2_ROTINA_* (Renato)", "Janela e delegação de janelas com o D2 (Renato, passkey)"];
for (const { n, st, det } of itens) console.log(`${{ certo: "✔", "por fazer": "…", ERRO: "✖" }[st]} ${n}${det ? ": " + det : ""}`);
console.log("\nNão dá para conferir daqui:"); for (const f of FORA) console.log("· " + f);
const erros = itens.filter((i) => i.st === "ERRO").length, resta = itens.filter((i) => i.st === "por fazer").length; console.log(`\n${erros ? `INCOERENTE: ${erros} item(ns); não seguir` : `coerente; ${resta} passo(s) por fazer neste repositório`}`); process.exit(erros ? 1 : 0);
