// D8 · servidor de LABORATÓRIO (127.0.0.1) que liga a tela de ASSINATURA do D7 (@f1644d3) ao servidor do D4 (@f977c0e). Ordem 22/12 15:03Z.
//   /assinatura-maestro/*, /alteracoes-maestro/*, /marca/*  → arquivos do D7 @f1644d3, extraídos do commit e conferidos pelo blob, sem alteração
//   /assinatura-maestro/simulacao.mjs                      → a LIGAÇÃO do D8 (ligacao-d4.mjs) no lugar da simulação do D7
//   /lab/config                                            → tarefa (na Central), demanda, tela, largura e o pedido (para a comparação)
//   POST /lab/d4/apresentar | /lab/d4/decidir | /lab/d4/conferir, GET /lab/d4/situacao  → { status, corpo } como o D7 espera
//        apresentar e decidir passam pelo fluxo do D8 (fluxo.mjs: relê ramo, prévia e parecer; CA-1..CA-10) e só então pela Central do D4;
//        situacao: se há publicação em andamento, faz antes a CONSULTA DE COMPROVAÇÃO (fluxo.comprovar → POST /maestro/publicacao do D4)
//        e devolve, além do que a Central diz, d8_publicacao = os cinco passos (aprovação, autorização, início, main, site)
//   POST /lab/passkey                                      → assinatura com a passkey FICTÍCIA de laboratório (chave de teste do D4)
// Para testes: perderResposta() faz a PRÓXIMA decisão ser registrada e a resposta se perder (a conexão cai), como numa queda de rede.
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { extrairD7, DESTINO, D7_ASSINATURA } from "../adaptador-previa/alheios-d7.mjs";
import { TELA } from "../decisao-d4/central-d4-lab.mjs";
const AQUI = dirname(fileURLToPath(import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
export const LARGURA = 1280;

/** fluxo = o fluxo do D8 (com a porta do D4); d4 = a porta; demanda = DM-…; pedido = a lista do que foi pedido (ALTERACAO-MAESTRO/1) */
export async function iniciarServidorAssinatura({ fluxo, d4, demanda, pedido }) {
  const d7 = extrairD7(DESTINO, D7_ASSINATURA), chamadas = [];
  const estado = () => JSON.parse(JSON.parse(readFileSync(fluxo.arquivo, "utf8")).maestro).estado.demandas.find((d) => d.id === demanda);
  const tarefaFluxo = () => estado().tarefa, tarefaCentral = () => d4.tarefaD4(tarefaFluxo());
  let perder = 0;
  const sem = (x) => { const { st, ...r } = x || {}; return r; };
  const srv = createServer(async (q, r) => {
    const u = new URL(q.url, "http://lab"), cam = normalize(decodeURIComponent(u.pathname));
    const json = (st, x) => { r.writeHead(st, { "content-type": TIPOS[".json"], "cache-control": "no-store" }); r.end(JSON.stringify(x)); };
    const resposta = (status, corpo, rota) => { chamadas.push({ rota, status, em: new Date().toISOString(), ...(corpo?.erro ? { erro: corpo.erro } : {}) }); return json(200, { status, corpo }); };
    const corpo = async () => { let t = ""; for await (const x of q) t += x; return JSON.parse(t || "{}"); };
    try {
      if (cam === "/lab/config") return json(200, { tarefa: tarefaCentral(), demanda, tela: TELA, largura: LARGURA, pedido, laboratorio: true });
      if (q.method === "POST" && cam === "/lab/passkey") { const b = await corpo(); return json(200, { assinatura: d4.assinar(String(b.corpo || "")), aviso: "passkey FICTÍCIA de laboratório (chave de teste do D4)" }); }
      if (cam.startsWith("/lab/d4/")) {
        const rota = cam.slice(8), t = tarefaCentral();
        if (q.method === "GET" && rota === "situacao") {
          if (u.searchParams.get("tarefa") !== t) return resposta(422, { erro: "tarefa inválida" }, rota);
          const ep = fluxo.estadoPublicacao(demanda); if (["publicacao_iniciada", "incorporada_ao_main"].includes(ep.estado)) await fluxo.comprovar(demanda);
          const s = await d4.situacao({ tarefa: tarefaFluxo() }); return resposta(s.st, { ...sem(s), d8_publicacao: fluxo.estadoPublicacao(demanda) }, rota);
        }
        if (q.method !== "POST") return resposta(405, { erro: "método não aceito" }, rota);
        const b = await corpo();
        if (rota === "apresentar") {
          if (b.tarefa !== t || b.demanda !== demanda || b.tela !== TELA || b.largura !== LARGURA) return resposta(422, { erro: "informe a tarefa, a demanda, a tela e a largura desta alteração" }, rota);
          const x = await fluxo.apresentar(demanda); return x.ok ? resposta(201, sem(x.previa.apresentacao), rota) : resposta(x.st ?? 409, { erro: x.motivo }, rota);
        }
        if (rota === "decidir") {
          const x = await fluxo.decidir({ demanda, tipo: b.tipo, corpo: b, texto: b.texto, valores: b.valores });
          if (perder > 0) {   // a resposta começa e a conexão cai no meio (sem isso o navegador repete sozinho o envio numa conexão nova)
            perder--; chamadas.push({ rota, status: "resposta_perdida", ok: x.ok }); r.writeHead(200, { "content-type": TIPOS[".json"], "content-length": "4096" }); r.write("{"); return setTimeout(() => r.destroy(), 50); }
          if (!x.ok) return resposta(x.st ?? 409, { erro: x.erro ?? x.motivo }, rota);
          return x.resposta ? resposta(x.resposta.st, sem(x.resposta), rota) : resposta(200, { repetida: true, decisao: x.decisao?.prova?.id }, rota);
        }
        if (rota === "conferir") { if (b.tarefa !== t) return resposta(422, { erro: "tarefa inválida" }, rota); const c = await d4.conferir({ tarefa: tarefaFluxo() }); return resposta(c.st, sem(c), rota); }
        return resposta(404, { erro: "rota desconhecida" }, rota);
      }
      if (q.method !== "GET") { r.writeHead(405); return r.end(); }
      if (cam === "/favicon.ico") { r.writeHead(204); return r.end(); }
      const f = cam === "/assinatura-maestro/simulacao.mjs" ? join(AQUI, "ligacao-d4.mjs")
        : /^\/(assinatura-maestro|alteracoes-maestro)\//.test(cam) || cam === "/marca/simbolo.png" ? join(d7, cam) : null;
      if (!f || (!f.startsWith(d7) && !f.startsWith(AQUI)) || !existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream", "cache-control": "no-store" }); r.end(readFileSync(f));
    } catch (e) { json(500, { erro: String(e?.message || e) }); }
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return { base, pagina: `${base}/assinatura-maestro/index.html`, chamadas, perderResposta: (n = 1) => { perder = n; }, fechar: () => new Promise((ok) => { srv.closeAllConnections?.(); srv.close(ok); }) };
}
