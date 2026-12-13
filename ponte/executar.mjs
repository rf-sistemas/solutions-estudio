// Ponte dos agentes (OD 015 · M-04 e M-02) — roda no GitHub Actions, de graça (repositório público).
// Cada agente fala com o registro PTS (pts-hml) com a PRÓPRIA credencial, guardada como segredo do repositório
// (PTS_<AGENTE>_TOKEN e PTS_<AGENTE>_HMAC). Nenhum SQL de administrador participa da chamada.
// O agente pede por git: grava ponte/pedidos/<id>.json neste ramo e envia (push). O workflow processa os pedidos ainda
// sem resposta, grava ponte/respostas/<id>.json e devolve ao ramo. O pedido nunca leva segredo.
//
// Ações: caixa · tarefa {tarefa} · nota {tarefa, para, texto} · entregar {tarefa, pasta, principal}
// "entregar" (M-02): os testes da entrega rodam AQUI, no runner do GitHub, com `deno test` SEM NENHUMA PERMISSÃO (sem rede,
// sem variáveis de ambiente, sem disco fora da leitura da pasta) — o código entregue não alcança a credencial. A saída que vira
// evidência é a do runner, com o endereço público da execução, e não a que o executor relataria.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";

const BASE = process.env.PTS_URL || "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml";
const EXECUCAO = process.env.EXECUCAO_URL || "(execução local)";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname));
const canon = (v) => v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
const hmac = (k, s) => crypto.createHmac("sha256", k).update(s).digest("hex");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const AGENTES = { "dev1-claude": "DEV1" };   // agente → prefixo dos segredos (acrescentar aqui quando outro agente ganhar credencial)

function credencial(agente) {
  const p = AGENTES[agente]; if (!p) throw new Error(`agente ${agente} não tem credencial nesta ponte`);
  const token = process.env[`PTS_${p}_TOKEN`] || "", chave = process.env[`PTS_${p}_HMAC`] || "";
  if (!token || !chave) throw new Error(`faltam os segredos PTS_${p}_TOKEN e PTS_${p}_HMAC no repositório`);
  return { agente, emissor: agente, token, chave };
}
function cliente(c) {
  const selar = (corpo) => ({ ...corpo, integridade: { alg: "HMAC-SHA256", emissor: c.emissor, chave_id: "k1", assinatura: hmac(c.chave, canon(corpo)) } });
  const chamar = async (metodo, rota, corpo) => {
    const r = await fetch(BASE + rota, { method: metodo, headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(selar(corpo)) : undefined });
    const txt = await r.text(); let d = null; try { d = JSON.parse(txt); } catch { d = { txt: txt.slice(0, 500) }; }
    return { status: r.status, d };
  };
  return { chamar };
}

async function entregar(c, api, p, log) {
  const id = p.tarefa;
  const pasta = path.resolve(RAIZ, "entregas", p.pasta);
  if (!pasta.startsWith(path.join(RAIZ, "entregas") + path.sep)) throw new Error("pasta fora de ponte/entregas");
  const cx = await api.chamar("GET", "/pts/v1/caixa");
  const item = (cx.d.itens || []).find((i) => i.tarefa === id && ["executar", "corrigir"].includes(i.motivo));
  if (item) { const rr = await api.chamar("POST", `/pts/v1/caixa/${item.id}/recebido`, { item: item.id, em: new Date().toISOString() }); log(`item ${item.id} (${item.motivo}) recebido → ${rr.status}`); }
  const t = (await api.chamar("GET", "/pts/v1/tarefas/" + id)).d;
  if (t.estado !== "atribuida") throw new Error(`a tarefa está em ${t.estado}, não em atribuida`);
  if (t.executor !== c.agente) throw new Error(`o executor da tarefa é ${t.executor}`);
  const ev = async (e) => {
    const r = await api.chamar("POST", `/pts/v1/tarefas/${id}/eventos`, { tarefa: id, seq_esperada: t.proximo_seq, por: c.agente, em: new Date().toISOString(), evento: e });
    log(`${e.tipo}${e.estado ? " " + e.estado : ""} → ${r.status}${r.d?.erro ? " " + r.d.erro : ""}`);
    if (r.status !== 201) throw new Error("evento recusado: " + JSON.stringify(r.d));
    t.proximo_seq = r.d.seq_atual + 1;
  };
  const arquivo = async (nome, bytes) => {
    const s = sha(bytes);
    const r = await api.chamar("POST", "/pts/v1/arquivos", { tarefa: id, nome, conteudo_base64: Buffer.from(bytes).toString("base64"), sha256: s });
    if (!(r.status === 201 || r.d?.ja_existia)) throw new Error(`arquivo recusado: ${r.status} ${JSON.stringify(r.d)}`);
    log(`arquivo ${nome} → ${r.d.ref}`); return { ref: r.d.ref, sha256: s };
  };
  await ev({ tipo: "estado", estado: "em_execucao", obs: `${c.agente} pela ponte do GitHub Actions (credencial própria, sem SQL de administrador) — ${EXECUCAO}` });
  // M-02: testes executados AQUI, sem permissão nenhuma no Deno
  const junit = path.join(fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || "/tmp", "junit-")), "testes.junit.xml");
  const r = spawnSync("deno", ["test", "--no-config", "--no-prompt", "--allow-read=.", "--junit-path=" + junit], { cwd: pasta, encoding: "utf8", env: { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: "1", DENO_DIR: process.env.DENO_DIR || "" }, timeout: 300000 });
  const passou = r.status === 0;
  const saida = [`execução independente dos testes — runner do GitHub Actions: ${EXECUCAO}`, `deno ${spawnSync("deno", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0]}`,
    `$ deno test --no-config --no-prompt --allow-read=. (pasta ponte/entregas/${p.pasta})`, `(saída ${r.status})`, (r.stdout || "") + (r.stderr || "")].join("\n").replace(/\x1b\[[0-9;]*m/g, "");
  log(`testes no runner: ${passou ? "PASSARAM" : "FALHARAM"} (saída ${r.status})`);
  const ta = await arquivo(`testes-runner-t${t.tentativas + 1}.txt`, Buffer.from(saida));
  await ev({ tipo: "evidencia", evidencia: { tipo: "arquivo", ref: ta.ref, sha256: ta.sha256, descricao: `testes executados no runner do GitHub Actions (independente da sessão do executor): ${EXECUCAO}`, em: new Date().toISOString() } });
  // JUnit (formato que os revisores leem), gerado pelo próprio deno test no runner. Toda evidência da entrega vai com tipo
  // "arquivo": é o que a revisão técnica da ia-propria lê (entregasDoExecutor, IAP v0.1.8)
  if (fs.existsSync(junit)) {
    const ju = await arquivo(`testes-runner-t${t.tentativas + 1}.junit.xml`, fs.readFileSync(junit));
    await ev({ tipo: "evidencia", evidencia: { tipo: "arquivo", ref: ju.ref, sha256: ju.sha256, descricao: `JUnit dos testes no runner do GitHub Actions: ${EXECUCAO}`, em: new Date().toISOString() } });
  }
  await ev({ tipo: "custo", custo: { usd: 0, obs: "GitHub Actions gratuito (repositório público); nenhum provedor pago" } });
  if (!passou) { await ev({ tipo: "estado", estado: "erro", obs: "os testes da entrega falharam no runner" }); return { passou }; }
  for (const nome of fs.readdirSync(pasta).filter((n) => n !== path.basename(p.principal)).sort()) {
    const a = await arquivo(nome, fs.readFileSync(path.join(pasta, nome)));
    await ev({ tipo: "evidencia", evidencia: { tipo: "arquivo", ref: a.ref, sha256: a.sha256, descricao: (/_test\.|\.test\./.test(nome) ? "testes da entrega (" : "arquivo da entrega (") + nome + ")", em: new Date().toISOString() } });
  }
  const ca = await arquivo(path.basename(p.principal), fs.readFileSync(path.join(pasta, p.principal)));   // a entrega é o ÚLTIMO arquivo
  await ev({ tipo: "evidencia", evidencia: { tipo: "arquivo", ref: ca.ref, sha256: ca.sha256, descricao: "código entregue (" + p.principal + ")", em: new Date().toISOString() } });
  await ev({ tipo: "estado", estado: "executada", obs: `entrega ${p.principal} (sha256 ${ca.sha256.slice(0, 16)}…) · testes no runner ${ta.sha256.slice(0, 16)}… · ${EXECUCAO}` });
  return { passou, entrega: ca, testes: ta };
}

async function processar(arq) {
  const p = JSON.parse(fs.readFileSync(arq, "utf8"));
  const linhas = []; const log = (m) => { const l = new Date().toISOString() + " " + m; linhas.push(l); console.log(l); };
  let resultado = null, erro = null;
  try {
    if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(String(p.id || ""))) throw new Error("id do pedido inválido");
    const c = credencial(p.agente); const api = cliente(c);
    if (p.acao === "caixa") resultado = await api.chamar("GET", "/pts/v1/caixa");
    else if (p.acao === "tarefa") resultado = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa));
    else if (p.acao === "nota") {
      const t = (await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa))).d;
      resultado = await api.chamar("POST", `/pts/v1/tarefas/${p.tarefa}/eventos`, { tarefa: p.tarefa, seq_esperada: t.proximo_seq, por: c.agente, em: new Date().toISOString(), evento: { tipo: "nota", para: p.para, texto: p.texto } });
    } else if (p.acao === "entregar") resultado = await entregar(c, api, p, log);
    else throw new Error("ação desconhecida: " + p.acao);
  } catch (e) { erro = String(e?.message || e); log("ERRO " + erro); }
  return { pedido: p.id, agente: p.agente, acao: p.acao, execucao: EXECUCAO, em: new Date().toISOString(), resultado, erro, log: linhas };
}

const pedidos = path.join(RAIZ, "pedidos"), respostas = path.join(RAIZ, "respostas");
fs.mkdirSync(respostas, { recursive: true });
for (const nome of fs.readdirSync(pedidos).filter((n) => n.endsWith(".json")).sort()) {
  const destino = path.join(respostas, nome);
  if (fs.existsSync(destino)) continue;
  console.log("== pedido " + nome);
  fs.writeFileSync(destino, JSON.stringify(await processar(path.join(pedidos, nome)), null, 1) + "\n");
}
