// D8 · Demanda nº 20 · integração do canal da Joana — liga, NO NAVEGADOR, o canal verdadeiro do D4 à tela do Estúdio (modo ?canal=d4).
// Laboratório da prévia (sem servidor): o banco v4 do D4 roda no PGlite deste navegador (IndexedDB, descartável), a rota do D4 roda
// atrás do anfitrião autenticado do D8 e o Storage privado é um IndexedDB à parte. Com ?lab=servidor, as mesmas chamadas vão por HTTP
// ao servidor do laboratório (bin/laboratorio.mjs, Postgres 16 descartável): a tela e a fila não mudam.
// Só UMA aba por navegador abre o banco (trava do navegador): as outras ficam com o canal "indisponível" e a fila delas espera.
import { criarAnfitriao, sessoesLaboratorio, armazemMemoria } from "./anfitriao-rota.mjs";
import { montarCanal } from "./montar-canal.mjs";
import { criarPonteFila } from "./ponte-fila.mjs";
import { criarEquipe } from "./equipe-laboratorio.mjs";
import { abrirBanco } from "./banco-pglite.mjs";

const AQUI = new URL(".", import.meta.url);
const QS = new URLSearchParams(location.search);
const NOME_BANCO = "idb://sol-canal-d4-laboratorio-v1", NOME_ARQUIVOS = "sol_canal_d4_armazem_v1", TRAVA = "sol-canal-d4-banco";
const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n));

// Storage privado do laboratório (os arquivos que a rota grava, por <projeto>/<pessoa>/<sha256>): IndexedDB próprio, nunca o do aparelho
function idbMapa(nome) {
  const abrir = () => new Promise((ok, falha) => { const r = indexedDB.open(nome, 1); r.onupgradeneeded = () => r.result.createObjectStore("b"); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
  let db = null; const d = () => (db ||= abrir());
  const tx = async (modo, fn) => { const x = (await d()).transaction("b", modo); return new Promise((ok, falha) => { const r = fn(x.objectStore("b")); x.oncomplete = () => ok(r.result); x.onerror = () => falha(x.error); }); };
  return { set: (k, v) => tx("readwrite", (s) => s.put(v, k)), get: (k) => tx("readonly", (s) => s.get(k)), keys: () => tx("readonly", (s) => s.getAllKeys()) };
}

async function carregarD4() {
  const b = new URL("d4/joana-estudio-d4/", AQUI);
  const [c, a, r, m, k] = await Promise.all(["nucleo/cliente-estudio.mjs", "adaptador/canal-joana-d4.mjs", "rota/estudio-joana.mjs", "mcp/joana-estudio.mjs", "rota/conferir-cadastro.mjs"].map((f) => import(new URL(f, b).href)));
  return { ...c, ...a, ...r, ...m, ...k };
}

/** opções: { rede: () => boolean, aoMudar: () => void } — rede() é o mesmo "internet ligada" da tela (botão Internet) */
export async function ligar({ rede = () => navigator.onLine, aoMudar = () => {} } = {}) {
  const estado = { modo: QS.get("lab") === "servidor" ? "servidor" : "navegador", banco: "abrindo", erro: null, registro: [], dono: false };
  const d4 = await carregarD4();
  let equipe = null, atender = null, sessoes = null, banco = null;
  if (estado.modo === "servidor") {
    // laboratório com Postgres 16: o servidor faz o papel do anfitrião; aqui só o login fictício e o "fetch"
    atender = async ({ metodo, url, cabecalhos, corpo }) => {
      const r = await fetch(url, { method: metodo, headers: cabecalhos, body: corpo ?? undefined });
      return { status: r.status, corpo: await r.json().catch(() => ({})) };
    };
    const eq = (acao, args) => fetch("/laboratorio/equipe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao, args }) }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.erro); return j; });
    equipe = new Proxy({}, { get: (_, acao) => (acao === "then" ? undefined : (...args) => eq(acao, args)) });
    sessoes = { entrar: async (u, nome) => (await (await fetch("/laboratorio/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ u, nome }) })).json()).token };
    estado.banco = "servidor"; estado.dono = true;
  } else {
    // uma aba só com o banco: as outras esperam (a fila delas continua guardada)
    const obtida = await new Promise((ok) => navigator.locks.request(TRAVA, { ifAvailable: true }, (t) => { ok(!!t); return t ? new Promise(() => {}) : null; }));
    if (!obtida) { estado.banco = "outra_aba"; }
    else {
      try {
        const [{ PGlite }, { pgcrypto }] = await Promise.all([import(new URL("vendor/pglite/index.js", AQUI).href), import(new URL("vendor/pglite/contrib/pgcrypto.js", AQUI).href)]);
        const abrir = () => abrirBanco({ PGlite, pgcrypto, dataDir: NOME_BANCO, sqlInicial: async () => (await fetch(new URL("banco/banco-v4-previa.sql", AQUI))).text() });
        banco = await abrir().catch(async (e) => { if (!e.parcial) throw e; await zerarLaboratorio(); estado.refeito = true; return abrir(); });
        const armazem = armazemMemoria(idbMapa(NOME_ARQUIVOS));
        sessoes = sessoesLaboratorio({ pessoas: window.PessoasLaboratorio.PESSOAS, aleatorio });
        atender = criarAnfitriao({ rota: d4.rotaEstudioJoana, sessoes, rpc: banco.rpc, armazem, cadastro: d4.criarConferenciaCadastro(banco.rpc, window.PessoasLaboratorio.CHAVE_LABORATORIO), origens: [location.origin], registrar: (x) => { estado.registro.push(x); if (estado.registro.length > 200) estado.registro.shift(); } });
        equipe = criarEquipe({ sql: banco.sql, rpc: banco.rpc, ferramentasJoanaEstudio: d4.ferramentasJoanaEstudio, armazem, aleatorio });
        estado.banco = banco.novo ? "criado" : "aberto"; estado.dono = true;
      } catch (e) { estado.banco = "erro"; estado.erro = String(e && e.message || e); }
    }
  }
  aoMudar();
  const porPessoa = new Map();
  /** canal de uma pessoa logada; lerArquivo = bytes do anexo no aparelho (ClienteEstudio.Anexos) */
  async function pessoa(u, nome, { lerArquivo, outro, guarda }) {
    if (porPessoa.has(u)) return porPessoa.get(u);
    if (!atender) return null;
    const token = await sessoes.entrar(u, nome);
    const origem = location.origin;   // no modo servidor o navegador manda o Origin dele mesmo (cabeçalho proibido ao fetch)
    const { cliente, canal } = montarCanal({ d4, atender, token: () => token, origem, guarda, lerArquivo, aleatorio, rede, latencia: 60 });
    const ponte = criarPonteFila({ canal, cliente, outro, pessoaDe: (x) => x, lerArquivo, hashD6: typeof d4.hashDoDataUrl === "function" ? "texto" : "bytes" });
    const p = { cliente, canal, ponte, u };
    porPessoa.set(u, p); return p;
  }
  async function zerar() { try { await banco?.fechar(); } catch (_) {} await zerarLaboratorio(); }
  return { d4, estado, pessoa, equipe: () => equipe, banco: () => banco, zerar, escolherCanal: d4.escolherCanal };
}

/** apaga o banco e os arquivos do laboratório deste navegador SEM abri-los (antes de ligar; ex.: ?novo=1) */
export async function zerarLaboratorio() {
  const nomes = (await (indexedDB.databases ? indexedDB.databases() : Promise.resolve([]))).map((d) => d.name).filter((n) => n && (n.includes(NOME_BANCO.replace("idb://", "")) || n === NOME_ARQUIVOS));
  if (!nomes.includes(NOME_ARQUIVOS)) nomes.push(NOME_ARQUIVOS);
  await Promise.all(nomes.map((n) => new Promise((ok) => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => ok(); })));
}
