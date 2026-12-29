// Lista de contatos de EXEMPLO (laboratório, dados fictícios). Funções puras: sem rede, banco, relógio, sorteio ou gravação.
//   nova()                         → lista vazia
//   adicionar(lista, dados)        → { lista, contato }      alterar(lista, id, mudancas) → { lista, contato }
//   remover(lista, id)             → { lista, contato }      buscar(lista, texto = "")    → contatos em ordem de nome
//   conferir(lista)                → { ok, problemas } (também para lista editada à mão)
// Toda mudança devolve uma lista nova; a original não é alterada. Dado recusado: ErroContato, com todos os motivos.
export const VERSAO = "contatos-exemplo/1";
const CAMPOS = ["nome", "telefone", "email", "empresa"], MAX = { nome: 120, email: 254, empresa: 120 };

export class ErroContato extends Error {
  constructor(problemas) { super(problemas.join("; ")); this.name = "ErroContato"; this.problemas = problemas; }
}
const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const vazio = (x) => x === undefined || x === null || (typeof x === "string" && !x.trim());
const limpo = (x) => x.normalize("NFC").trim().replace(/\s+/g, " ");
const chave = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();   // sem acento nem maiúscula
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Guarda só DDD + número (10 dígitos, ou 11 com o 9 na frente). Não confere se o DDD ou a linha existem.
function telefone(x) {
  if (!/^\+?[\d\s().-]+$/.test(x)) return null;
  let d = x.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  else if (x.trim().startsWith("+")) return null;   // outro país
  return /^[1-9]\d(9\d{8}|[2-8]\d{7})$/.test(d) ? d : null;
}
const email = (x) => { const e = x.trim().toLowerCase(); return e.length <= MAX.email && /^[^\s@<>,;]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) ? e : null; };

function normalizar(dados) {
  if (!obj(dados)) throw new ErroContato(["contato: esperado um objeto"]);
  const p = [], c = {};
  for (const k of Object.keys(dados)) if (!CAMPOS.includes(k)) p.push(`${k}: campo desconhecido`);
  for (const k of CAMPOS) {
    const x = dados[k]; if (vazio(x)) continue;
    if (typeof x !== "string") { p.push(`${k}: esperado texto`); continue; }
    if (k === "telefone") { if (!(c[k] = telefone(x))) p.push("telefone: DDD + número do Brasil, 10 ou 11 dígitos"); }
    else if (k === "email") { if (!(c[k] = email(x))) p.push("email: formato nome@dominio.com"); }
    else { c[k] = limpo(x); if (c[k].length > MAX[k]) p.push(`${k}: no máximo ${MAX[k]} caracteres`); }
  }
  if (vazio(dados.nome)) p.push("nome: obrigatório");
  if (vazio(dados.telefone) && vazio(dados.email)) p.push("informe telefone ou email");
  if (p.length) throw new ErroContato(p);
  return c;
}
const repetidos = (contatos, c) => ["telefone", "email"].flatMap((k) => contatos.filter((o) => o.id !== c.id && c[k] && o[k] === c[k]).map((o) => `${k} já está no contato ${o.id} (${o.nome})`));

export const nova = () => ({ versao: VERSAO, proximo: 1, contatos: [] });

export function conferir(lista) {
  if (!obj(lista) || lista.versao !== VERSAO || !Array.isArray(lista.contatos)) return { ok: false, problemas: ["lista: formato ou versão desconhecida"] };
  const problemas = [], ids = new Set(), vistos = [];
  lista.contatos.forEach((c, i) => {
    const n = `contatos[${i}]`;
    if (!obj(c)) return problemas.push(`${n}: esperado um objeto`);
    const { id, ...dados } = c;
    if (!Number.isSafeInteger(id) || id < 1) problemas.push(`${n}: id inválido`);
    else if (ids.has(id)) problemas.push(`${n}: id repetido ${id}`);
    ids.add(id);
    try {
      const certo = normalizar(dados);
      for (const k of Object.keys(dados)) if (dados[k] !== certo[k]) problemas.push(`${n}: ${k} fora do padrão guardado`);
      problemas.push(...repetidos(vistos, { ...certo, id: null }).map((x) => `${n}: ${x}`));
      vistos.push({ ...certo, id });
    } catch (e) { if (!(e instanceof ErroContato)) throw e; problemas.push(...e.problemas.map((x) => `${n}: ${x}`)); }
  });
  if (!Number.isSafeInteger(lista.proximo) || lista.proximo < 1 || [...ids].some((id) => id >= lista.proximo)) problemas.push("proximo: tem de ser maior que todos os ids");
  return { ok: !problemas.length, problemas };
}
function abrir(lista) {
  const r = conferir(lista); if (!r.ok) throw new ErroContato(["a lista de partida não confere", ...r.problemas]);
  return structuredClone(lista);
}
function achar(l, id) {
  const i = l.contatos.findIndex((c) => c.id === id); if (i < 0) throw new ErroContato([`contato ${id} não existe`]);
  return i;
}
function semRepetir(l, c) { const p = repetidos(l.contatos, c); if (p.length) throw new ErroContato(p); return c; }

export function adicionar(lista, dados) {
  const l = abrir(lista), c = semRepetir(l, { id: l.proximo, ...normalizar(dados) });
  l.contatos.push(c); l.proximo++;   // o id de um contato removido nunca volta a ser usado
  return { lista: l, contato: { ...c } };
}
// Só muda o que vier em "mudancas"; null ou "" apaga o campo.
export function alterar(lista, id, mudancas) {
  const l = abrir(lista), i = achar(l, id); if (!obj(mudancas)) throw new ErroContato(["mudanças: esperado um objeto"]);
  const { id: _, ...atual } = l.contatos[i], c = semRepetir(l, { id, ...normalizar({ ...atual, ...mudancas }) });
  l.contatos[i] = c; return { lista: l, contato: { ...c } };
}
export function remover(lista, id) { const l = abrir(lista), [contato] = l.contatos.splice(achar(l, id), 1); return { lista: l, contato }; }

// Todas as palavras têm de aparecer em nome, empresa ou email. Texto só de número também procura no telefone.
export function buscar(lista, texto = "") {
  const l = abrir(lista), t = String(texto).trim(), palavras = chave(t).split(/\s+/).filter(Boolean);
  const numero = /^\+?[\d\s().-]+$/.test(t) ? telefone(t) ?? t.replace(/^\+55/, "").replace(/\D/g, "") : "";
  const bate = (c) => { const onde = chave([c.nome, c.empresa, c.email].filter(Boolean).join("\n")); return palavras.every((p) => onde.includes(p)) || (numero !== "" && (c.telefone ?? "").includes(numero)); };
  return l.contatos.filter(bate).sort((a, b) => comparar(chave(a.nome), chave(b.nome)) || a.id - b.id);
}
export const formatarTelefone = (d) => (d ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : "");
