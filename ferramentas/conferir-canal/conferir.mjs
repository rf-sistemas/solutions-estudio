#!/usr/bin/env node
// Conferidor de prontidão do canal de um desenvolvedor (padrão: D8). Só LÊ arquivos e o git local: sem rede, sem gravar, e nenhum conteúdo de chave ou segredo sai na resposta.
// Uso: node conferir.mjs <pasta do solutions-estudio> [--central prontidao.json] [--json]
//   --central  resposta de pts_hml.jd_prontidao('desenvolvedor-8'), guardada em arquivo por quem tem acesso ao banco
// Saída: 0 = nada falta · 1 = falta algo ou algo não pôde ser conferido · 2 = uso errado
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";

export const D8 = { agente: "desenvolvedor-8", identidade: "d8-rotina", segredos: "PTS_DEV8", ramo: "ponte-d8", fluxo: "ponte-d8.yml", instrucoes: "docs/acionamento/dev8-rotina.md" };
const der = (pem, tipo) => { const k = crypto.createPublicKey(pem); if (k.asymmetricKeyType !== tipo) throw new Error("tipo"); return k.export({ type: "spki", format: "der" }); };
const json = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const semComentario = (y) => y.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");

/** Devolve [{ item, situacao: "ok" | "falta" | "nao_conferido", detalhe }]. `agora` só existe para os testes. */
export async function conferir(raiz, { central = null, alvo = D8, agora = Date.now() } = {}) {
  const r = [], p = (...x) => path.join(raiz, ...x), item = (nome, faltas, naoConferido = null) => r.push({ item: nome, situacao: faltas.length ? "falta" : naoConferido ? "nao_conferido" : "ok", detalhe: faltas.join("; ") || naoConferido || "" });

  // 1 e 2. identidade publicada, e só deste agente
  const pasta = p("ponte/v2/chaves"), arq = path.join(pasta, alvo.identidade + ".json"); let id = null, minhas = []; const f1 = [];
  if (!fs.existsSync(arq)) f1.push(`falta publicar ponte/v2/chaves/${alvo.identidade}.json`);
  else try {
    const bruto = fs.readFileSync(arq, "utf8"); if (/PRIVATE KEY/.test(bruto)) f1.push("o arquivo traz chave PRIVADA: apague e gere outro par");
    id = JSON.parse(bruto); if (id.agente !== alvo.agente || id.identidade !== alvo.identidade) f1.push("a identidade é de outro agente"); if (id.segredos !== alvo.segredos) f1.push("os segredos indicados não são " + alvo.segredos);
    try { minhas = [der(id.assinatura_ed25519, "ed25519"), der(id.cifra_x25519, "x25519")]; if (crypto.createHash("sha256").update(Buffer.concat(minhas)).digest("hex").slice(0, 32) !== id.impressao) f1.push("a impressão não confere com as chaves públicas"); } catch { f1.push("as chaves públicas não foram geradas ou são inválidas"); }
    if (id.pedido_cifrado_obrigatorio !== true) f1.push("o pedido cifrado não está obrigatório"); if (id.ativa !== true) f1.push("a identidade está desligada (ativa: false)");
  } catch { f1.push("o arquivo da identidade está ilegível"); }
  item("identidade publicada", f1);
  const f2 = []; for (const n of fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((x) => x.endsWith(".json") && x !== alvo.identidade + ".json") : []) {
    let o; try { o = json(path.join(pasta, n)); } catch { continue; } if (o.segredos === alvo.segredos) f2.push(`${n} usa os mesmos segredos`);
    for (const [c, t] of [["assinatura_ed25519", "ed25519"], ["cifra_x25519", "x25519"]]) { let d; try { d = der(o[c], t); } catch { continue; } if (minhas.some((m) => m.equals(d))) f2.push(`${n} tem a mesma chave (${c})`); } }
  item("identidade só deste agente", f2, minhas.length ? null : "depende das chaves públicas");

  // 3. fluxo do GitHub no ramo principal: ambiente, ramo e segredos próprios
  const fx = p(".github/workflows", alvo.fluxo), f3 = []; let sinal = null;
  if (!fs.existsSync(fx)) f3.push(`falta .github/workflows/${alvo.fluxo} no ramo principal`);
  else { const y = semComentario(fs.readFileSync(fx, "utf8")); sinal = y.match(/workflows:\s*\[\s*"([^"]+)"\s*\]/)?.[1] ?? null;
    if (!new RegExp(`environment:\\s*${alvo.ramo}\\s*$`, "m").test(y)) f3.push(`o ambiente não é ${alvo.ramo}`); if (!new RegExp(`ref:\\s*${alvo.ramo}\\s*$`, "m").test(y)) f3.push(`não lê o ramo ${alvo.ramo}`); if (!sinal) f3.push("não escuta o sinal");
    const usados = [...new Set([...y.matchAll(/secrets(?:\.(\w+)|\s*\[\s*['"](\w+)['"]\s*\])/g)].map((m) => m[1] || m[2]))]; for (const s of ["_TOKEN", "_HMAC"].map((x) => alvo.segredos + x)) if (!usados.includes(s)) f3.push("não recebe " + s);
    for (const s of usados) if (!s.startsWith(alvo.segredos + "_") && s !== "GITHUB_TOKEN") f3.push("recebe segredo de outro agente: " + s); if (/toJSON\(\s*secrets\s*\)|secrets:\s*inherit/i.test(y)) f3.push("repassa todos os segredos");
    if (/\b(pull_request(_target)?|issue_comment|push)\b\s*:/.test(y)) f3.push("dispara por pedido ou comentário de fora; só o sinal e a agenda podem"); }
  item("fluxo da ponte", f3);

  // 4. ramo da ponte, pela cópia local do git
  const f4 = []; let nc4 = null, ref = null; const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try { git("rev-parse", "--git-dir"); for (const x of ["refs/remotes/origin/" + alvo.ramo, "refs/heads/" + alvo.ramo]) if (!ref) try { git("rev-parse", "--verify", "-q", x); ref = x; } catch { /* tenta o próximo */ } } catch { nc4 = "a pasta não é um repositório git"; }
  if (!nc4 && !ref) f4.push(`o ramo ${alvo.ramo} não existe nesta cópia (atualize com git fetch antes de concluir)`);
  if (ref) { const ler = (x) => { try { return git("show", `${ref}:${x}`); } catch { return null; } }; if (ler("ponte/processados.txt") === null) f4.push("falta ponte/processados.txt no ramo"); const s = ler(".github/workflows/sinal.yml");
    if (s === null) f4.push("falta o sinal no ramo"); else { const y = semComentario(s), nome = y.match(/^name:\s*"?([^"\n]+?)"?\s*$/m)?.[1]; if (/secrets\b/.test(y)) f4.push("o sinal usa segredo, e não pode"); if (sinal && nome !== sinal) f4.push("o nome do sinal não é o que o fluxo escuta"); } }
  item("ramo da ponte", f4, nc4);

  // 5. autorização do Renato para a Joana ordenar a este agente
  const f5 = []; let nc5 = null;
  try { const a = json(p("custodia/chaves-ordens.json")), d = a.delegacoes?.joana; if (!d?.para?.includes(alvo.agente)) f5.push("a delegação da Joana não inclui " + alvo.agente); else if (!(d.tipos_por_agente?.[alvo.agente] ?? d.tipos ?? []).includes("executar")) f5.push("a delegação não permite executar");
    if (!a.chaves?.some((c) => c.emissor === "joana" && Date.parse(c.valida_ate) > agora)) f5.push("a chave da Joana está ausente ou vencida");
    try { const K = await import(pathToFileURL(p("custodia/ordens-core.mjs")).href), x = await K.conferirArquivoChaves(a, json(p("custodia/renato-passkey.json"))); if (x?.ok !== true) f5.push("a assinatura do Renato não confere com este conteúdo"); } catch { nc5 = "não foi possível conferir a assinatura do Renato"; }
  } catch { f5.push("custodia/chaves-ordens.json ausente ou ilegível"); }
  item("delegação assinada pelo Renato", f5, nc5);

  // 6. instruções fixas  ·  7. o que só o banco sabe
  item("instruções da rotina", fs.existsSync(p(alvo.instrucoes)) ? [] : ["falta " + alvo.instrucoes]);
  if (!central) item("Central (cadastro, limites, disparo)", [], "passe --central com a resposta de jd_prontidao"); else if (central.agente !== alvo.agente || typeof central.pronto !== "boolean") item("Central (cadastro, limites, disparo)", ["o arquivo não é a prontidão deste agente"]);
  else item("Central (cadastro, limites, disparo)", central.pronto ? [] : (central.faltas?.length ? central.faltas.map((f) => String(f.falta ?? f.item ?? "item sem nome")) : ["a Central diz que não está pronto"]));
  return r;
}

export const texto = (r) => r.map((x) => `${{ ok: "OK     ", falta: "FALTA  ", nao_conferido: "SEM VER" }[x.situacao]} ${x.item}${x.detalhe ? ": " + x.detalhe : ""}`).join("\n") + `\n\n${r.every((x) => x.situacao === "ok") ? "PRONTO: nada falta." : `NÃO LIGUE AINDA: ${r.filter((x) => x.situacao === "falta").length} item(ns) faltando, ${r.filter((x) => x.situacao === "nao_conferido").length} sem conferir.`}`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), ic = a.indexOf("--central"), arq = ic >= 0 ? a.splice(ic, 2)[1] : null, emJson = a.includes("--json"), [raiz, ...resto] = a.filter((x) => x !== "--json"); let central = null;
  if (!raiz || resto.length || !fs.existsSync(raiz) || (ic >= 0 && !arq)) { console.error("uso: node conferir.mjs <pasta do solutions-estudio> [--central prontidao.json] [--json]"); process.exit(2); }
  if (arq) try { central = json(arq); } catch { console.error("o arquivo de --central não é um JSON legível"); process.exit(2); }
  const r = await conferir(raiz, { central }); console.log(emJson ? JSON.stringify(r, null, 1) : texto(r)); process.exit(r.every((x) => x.situacao === "ok") ? 0 : 1);
}
