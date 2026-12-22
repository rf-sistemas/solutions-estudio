// D8 · ligação da tela de ASSINATURA do D7 (@f1644d3) à Central do D4 (@f977c0e) que roda DENTRO DA PÁGINA (sem servidor).
// Na página, este arquivo é servido como assinatura-maestro/simulacao.mjs, no lugar da simulação do D7, como o servidor de laboratório faz
// com ligacao-d4.mjs. Nenhum arquivo do D7 muda. Mesma forma (criarSimulacao, PEDIDO, LARGURA) e as mesmas regras da ligação do servidor:
//   - porta.{apresentar, decidir, conferir, situacao} vão às rotas maestro/* da Central do D4 na página;
//   - assinar(texto) = passkey FICTÍCIA de laboratório (a chave de teste do D4), depois da folha "Confirme no tablet";
//   - sem "depois": Novo ajuste e Desistir ocultos; painel "Simulação" do D7 escondido; cenários por endereço desligados.
// O que a tela do D7 não mostra (início da publicação, site) e o botão "Publicar no laboratório" ficam numa faixa do D8 no rodapé.
import { iniciarCentral } from "./d8/central-d4.js";

if (location.hash) history.replaceState(null, "", location.pathname + location.search);
addEventListener("hashchange", (ev) => ev.stopImmediatePropagation(), true);
document.querySelector("details.sim")?.setAttribute("hidden", "");
for (const el of document.querySelectorAll(".ficticio")) el.textContent = "Laboratório no navegador · Central do D4 · passkey fictícia";

// ---- aviso de carga (a Central leva alguns segundos para subir no tablet) ----
const capa = document.createElement("div");
capa.style.cssText = "position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:rgba(11,31,75,.92);color:#fff;font:600 20px system-ui;text-align:center;padding:24px";
capa.textContent = "Preparando o laboratório…"; document.body.append(capa);
const aviso = (t) => { if (t) capa.textContent = t; };
const ler = async (f, tipo) => { const r = await fetch(new URL("./d8/" + f, import.meta.url)); if (!r.ok) throw new Error(f + ": " + r.status); return tipo === "json" ? r.json() : r.text(); };
let C, cfg;
try {
  aviso("Lendo o retrato do piloto…");
  const [estado, github, config] = await Promise.all([ler("estado.json", "json"), ler("github.json", "json"), ler("config.json", "json")]);
  cfg = config; C = await iniciarCentral({ estado, github, config, aviso });
  capa.remove();
} catch (e) { capa.textContent = "Não foi possível preparar o laboratório: " + (e?.message || e); throw e; }
export const PEDIDO = cfg.pedido, LARGURA = cfg.largura;

// ---- passkey FICTÍCIA (mesma conta do assinar.mjs do D4, com WebCrypto) ----
const te = new TextEncoder(), b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha = async (b) => new Uint8Array(await crypto.subtle.digest("SHA-256", typeof b === "string" ? te.encode(b) : b));
const chavePrivada = crypto.subtle.importKey("jwk", { ...cfg.jwk_ficticia, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
const der = (bruto) => { const int = (x) => { let i = 0; while (i < x.length - 1 && x[i] === 0) i++; x = x.slice(i); return x[0] & 0x80 ? Uint8Array.of(0, ...x) : x; };
  const r = int(bruto.slice(0, 32)), s = int(bruto.slice(32)); return Uint8Array.of(0x30, r.length + s.length + 4, 0x02, r.length, ...r, 0x02, s.length, ...s); };
async function assinarFicticio(corpo) {
  const k = cfg.chave_teste, cliente = te.encode(JSON.stringify({ type: "webauthn.get", challenge: b64u(await sha(corpo)), origin: k.origem, crossOrigin: false }));
  const aut = Uint8Array.of(...await sha(k.rp), 0x05, 0, 0, 0, 1);
  const bruto = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await chavePrivada, Uint8Array.of(...aut, ...await sha(cliente))));
  return { credencial: k.credencial, autenticador: b64u(aut), cliente: b64u(cliente), assinatura: b64u(der(bruto)) };
}

// ---- os cinco passos e a publicação no laboratório (D8) ----
const passos = { inicio: null, main: null, site: null, juncao: null };
const REPO = "rf-sistemas/solutions-estudio";
async function situacao() { return C.pede("maestro/situacao?tarefa=" + encodeURIComponent(cfg.tarefa), null, "GET"); }
async function publicarNoLaboratorio() {
  const s = (await situacao()).corpo, pb = s.publicacao || {};
  if (pb.estado !== "publicacao_autorizada" && pb.estado !== "publicada") return mostrar("A publicação ainda não foi autorizada.");
  const aut = (s.decisoes || []).filter((d) => d.motivo === "publicacao" && d.estado === "publicacao_autorizada").at(-1), commit = aut?.commit;
  if (!commit) return mostrar("Sem autorização vigente.");
  passos.inicio ??= new Date().toISOString(); faixa();
  if (!C.gh.noMain.has(commit)) { passos.juncao = C.juntar(REPO, commit); }
  const c = await C.pede("maestro/publicacao", { tarefa: cfg.tarefa });
  if (c.status >= 300) return mostrar("A Central não comprovou: " + (c.corpo.erro || c.status));
  passos.main ??= c.corpo.publicada_em || new Date().toISOString();
  // site do laboratório: os arquivos do main são os do commit autorizado (conferidos byte a byte na memória da página)
  const r = C.gh.repos[REPO], main = r.ramos.main, iguais = Object.keys(r.arquivos).filter((k) => k.startsWith(commit + "/")).every((k) => r.arquivos[main + k.slice(40)] === r.arquivos[k]);
  if (iguais) passos.site ??= new Date().toISOString();
  faixa(); mostrar("Publicado no laboratório. A tela atualiza em até 10 s.");
}

const barra = document.createElement("section");
barra.setAttribute("aria-label", "Laboratório do D8");
barra.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:50;background:#0b1f4b;color:#fff;font:15px/1.35 system-ui;padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;box-shadow:0 -2px 8px #0003";
document.body.append(barra); document.body.style.paddingBottom = "120px";
const hora = (t) => (t ? new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—");
let msg = "";
const mostrar = (t) => { msg = t; faixa(); };
async function faixa() {
  let pb = {}; try { pb = (await situacao()).corpo.publicacao || {}; } catch {}
  const itens = [["Aprovação", pb.aprovada_em], ["Autorização", pb.autorizada_em], ["Início", passos.inicio], ["Main (Central)", pb.publicada_em], ["Site do laboratório", passos.site]];
  const pode = pb.estado === "publicacao_autorizada";
  barra.innerHTML = `<b style="margin-right:4px">Laboratório D8</b>${itens.map(([n, t]) => `<span style="opacity:${t ? 1 : .6}">${n}: <b>${hora(t)}</b></span>`).join("")}
    <span style="flex:1"></span>${pode ? `<button data-d8="publicar" style="font:600 15px system-ui;padding:10px 14px;border-radius:10px;border:0;background:#e0115f;color:#fff">Publicar no laboratório</button>` : ""}
    <button data-d8="novo" style="font:600 15px system-ui;padding:10px 14px;border-radius:10px;border:1px solid #fff8;background:transparent;color:#fff">Começar de novo</button>
    ${msg ? `<span style="flex-basis:100%;opacity:.85">${msg.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</span>` : ""}`;
}
barra.addEventListener("click", (ev) => { const a = ev.target.closest("[data-d8]")?.dataset.d8; if (a === "publicar") publicarNoLaboratorio().catch((e) => mostrar(String(e.message || e))); if (a === "novo") location.reload(); });
faixa(); setInterval(faixa, 10000);

export function criarSimulacao() {
  const s = {
    tarefa: cfg.tarefa, demanda: cfg.demanda, tela: cfg.tela, laboratorio: true,
    porta: {
      apresentar: (p) => C.pede("maestro/apresentar", p),
      decidir: async (b) => { const r = await C.pede("maestro/decisoes", b); setTimeout(faixa, 300); return r; },
      conferir: (p) => C.pede("maestro/conferir", p),
      situacao: (t) => C.pede("maestro/situacao?tarefa=" + encodeURIComponent(t), null, "GET"),
    },
    depois: undefined,
    agora: () => Date.now(),
    assinar: (texto) => assinarFicticio(String(texto)),
    zerar() {}, versaoNova() {}, cancelarNaCentral() {}, iniciar() {}, publicar() {}, vencer() {},
    set proxima(x) {}, get proxima() { return null; },
  };
  window.D8_LAB = { config: cfg, central: C, passos };
  return s;
}
