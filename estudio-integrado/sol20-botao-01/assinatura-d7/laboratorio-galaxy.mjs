// D8 · laboratório da ASSINATURA aberto para o Galaxy Tab S9 (pedido do Renato, 22/12 15:50Z, sobre a entrega 44cbce6).
// Reaproveita a integração existente sem mudança: o piloto oficial (Consultar #6B7280 → #1D4ED8, 40 → 48 px) chega até "aguardando o Renato"
// e a tela de assinatura do D7 @f1644d3 é servida por servidor-assinatura.mjs, ligada à Central do D4 @f977c0e.
// O que este arquivo acrescenta é só a "porta da frente" numa porta fixa (padrão 8080, todas as interfaces):
//   /            página inicial: estado do piloto, botão "Abrir a assinatura" e "Começar de novo" (piloto novo, banco novo)
//   /novo        (POST) monta um piloto novo e troca o servidor interno
//   o resto      repassado ao servidor interno da assinatura (127.0.0.1), sem alteração
// A publicação continua só no laboratório: depois de autorizar, "Publicar no laboratório" faz a junção SIMULADA ao main do git local,
// a comprovação pela Central do D4 e a conferência do site do laboratório. Nada sai da máquina; passkey fictícia; dados fictícios.
// Uso: bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh   (variáveis: GALAXY_PORTA, GALAXY_HOST)
import { createServer, request } from "node:http";
import { join } from "node:path";
import { networkInterfaces } from "node:os";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro } from "../adaptador-previa/adaptador-maestro.mjs";
import { iniciarServidorAssinatura } from "./servidor-assinatura.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";

const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const PORTA = +(process.env.GALAXY_PORTA || 8080), HOST = process.env.GALAXY_HOST || "0.0.0.0";
const M = await carregarMaestro();
let atual = null, montando = null, n = 0;

async function novoPiloto() {
  const L = await montarLaboratorio({ decisao: "d4" }), f = L.fluxo();
  const { pedido } = await f.solicitar({ texto: PILOTO, chave: "SOL20-BOTAO-01-GALAXY-" + ++n }); await f.ciclo();
  const dm = "DM-" + pedido.codigo, fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M, fluxo: f, d4: L.d4 });
  const S = await iniciarServidorAssinatura({ fluxo: f, d4: L.d4, demanda: dm, pedido: (await ad.ler(dm)).pedido });
  const anterior = atual; atual = { L, f, dm, S, desde: new Date() }; await anterior?.S.fechar().catch(() => {});
  console.log(`piloto ${n} pronto: ${dm}`);
}
const garantir = () => (montando ??= novoPiloto().finally(() => { montando = null; }));

/** estado em palavras, para a página inicial */
async function resumo() {
  if (!atual) return { demanda: "—", estado: "montando…" };
  const e = atual.f.estadoPublicacao(atual.dm);
  return { demanda: atual.dm, estado: e.estado, passos: e, desde: atual.desde.toISOString() };
}
const NOMES = { aguardando_aprovacao: "aguardando a sua aprovação", aprovada: "aprovada; falta autorizar a publicação", publicacao_autorizada: "publicação autorizada; aguardando publicar (no laboratório)", publicacao_iniciada: "publicação iniciada", incorporada_ao_main: "incorporada ao main (comprovada pela Central)", disponivel_no_site: "disponível no site do laboratório", invalidada: "aprovação perdeu a validade (versão mudou)" };
const hora = (t) => t ? new Date(t).toLocaleTimeString("pt-BR", { timeZone: "America/Bahia" }) : "—";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function pagina(r) {
  const p = r.passos || {}, linha = (nome, v) => `<tr><td>${nome}</td><td>${hora(v)}</td></tr>`;
  const publicar = r.estado === "publicacao_autorizada" || r.estado === "publicacao_iniciada" || r.estado === "incorporada_ao_main";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laboratório · Assinatura do Maestro</title>
<style>body{font:17px/1.45 system-ui,sans-serif;margin:0;background:#eef1f7;color:#14213d}main{max-width:760px;margin:0 auto;padding:28px 20px}h1{font-size:24px;margin:0 0 6px}.aviso{background:#fff7e0;border:1px solid #f0d58a;border-radius:10px;padding:10px 14px;font-size:15px}
.card{background:#fff;border-radius:14px;padding:18px 20px;margin:16px 0;box-shadow:0 1px 3px #0001}a.bt,button{display:block;width:100%;box-sizing:border-box;text-align:center;font:600 18px system-ui;padding:16px;border-radius:12px;border:0;margin:10px 0;cursor:pointer;text-decoration:none}
a.bt{background:#1D4ED8;color:#fff}button{background:#fff;color:#1D4ED8;border:2px solid #1D4ED8}button.pub{background:#0f7a3d;color:#fff;border-color:#0f7a3d}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px solid #e5e8ef}td:last-child{text-align:right;font-variant-numeric:tabular-nums}small{color:#5b6478}</style></head>
<body><main><h1>Assinatura do Maestro · laboratório</h1>
<p class="aviso">Laboratório do D8 (commit 44cbce6): tela do D7 @f1644d3 + Central do D4 @f977c0e. Dados e passkey fictícios. Nada é publicado de verdade.</p>
<div class="card"><b>Piloto:</b> botão Consultar #6B7280 → #1D4ED8, altura 40 → 48 px<br><small>${esc(r.demanda)}</small>
<p style="font-size:19px;margin:12px 0 4px">Situação: <b>${esc(NOMES[r.estado] || r.estado)}</b></p>
<table>${linha("Aprovação", p.aprovacao)}${linha("Autorização", p.autorizacao)}${linha("Início da publicação", p.inicio)}${linha("Incorporação ao main", p.main)}${linha("Disponível no site", p.site)}</table></div>
<a class="bt" href="/assinatura-maestro/index.html">Abrir a assinatura</a>
${publicar ? `<form method="post" action="/publicar"><button class="pub">Publicar no laboratório (junção simulada + comprovação da Central)</button></form>` : ""}
<form method="post" action="/novo"><button>Começar de novo (piloto novo)</button></form>
<p><small>Na assinatura: "Assinar com passkey" abre a folha "Confirme no tablet"; toque em "Digital reconhecida". Horários de Brasília/Bahia. Esta página atualiza ao voltar a ela.</small></p>
</main></body></html>`;
}

function repassar(q, r) {
  const u = new URL(atual.S.base), x = request({ host: u.hostname, port: u.port, path: q.url, method: q.method, headers: { ...q.headers, host: u.host } }, (y) => { r.writeHead(y.statusCode, y.headers); y.pipe(r); });
  x.on("error", () => { if (!r.headersSent) r.writeHead(502); r.end(); }); q.pipe(x);
}

const srv = createServer(async (q, r) => {
  try {
    const cam = new URL(q.url, "http://x").pathname;
    if (q.method === "GET" && (cam === "/" || cam === "/index.html")) { r.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); return r.end(pagina(await resumo())); }
    if (q.method === "POST" && cam === "/novo") { await garantir(); r.writeHead(303, { location: "/" }); return r.end(); }
    if (q.method === "POST" && cam === "/publicar") { const s = atual; if (!s) { r.writeHead(303, { location: "/" }); return r.end(); }
      const out = await s.f.publicar(s.dm).catch((e) => ({ ok: false, motivo: String(e?.message || e) })); console.log("publicar:", out?.ok ?? out?.repetida ?? out?.motivo);
      r.writeHead(303, { location: "/" }); return r.end(); }
    if (cam === "/lab/estado") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(await resumo())); }
    if (!atual) await garantir();
    repassar(q, r);
  } catch (e) { if (!r.headersSent) r.writeHead(500, { "content-type": "text/plain; charset=utf-8" }); r.end("erro: " + (e?.message || e)); }
});

await garantir();
await new Promise((ok) => srv.listen(PORTA, HOST, ok));
const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
console.log(`\nLaboratório da assinatura no ar, porta ${PORTA}.`);
console.log(`  neste computador:      http://localhost:${PORTA}/`);
for (const ip of ips) console.log(`  na mesma rede (Wi-Fi): http://${ip}:${PORTA}/   (o Galaxy precisa de https ou da exceção do Chrome; ver LABORATORIO-GALAXY.md)`);
if (process.env.CODESPACE_NAME) console.log(`  Codespaces:            https://${process.env.CODESPACE_NAME}-${PORTA}.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || "app.github.dev"}/  (porta precisa estar Pública)`);
console.log("Ctrl+C encerra e apaga o banco descartável.\n");
const sair = async () => { await atual?.S.fechar().catch(() => {}); srv.close(); await fecharNavegador().catch(() => {}); process.exit(0); };
process.on("SIGINT", sair); process.on("SIGTERM", sair);
