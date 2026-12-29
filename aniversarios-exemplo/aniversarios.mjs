// Lista de aniversários de EXEMPLO (laboratório, dados fictícios). Funções puras: sem rede, banco, relógio, sorteio ou gravação.
//   nova()                           → lista vazia
//   adicionar(lista, dados)          → { lista, pessoa }     alterar(lista, id, mudancas) → { lista, pessoa }
//   remover(lista, id)               → { lista, pessoa }     conferir(lista)              → { ok, problemas }
//   doMes(lista, mes)                → pessoas do mês, por dia e nome
//   proximos(lista, hoje, dias = 30) → aniversários de hoje até "dias" à frente: { id, nome, data, faltam, idade }
// "hoje" é sempre informado (AAAA-MM-DD). Toda mudança devolve uma lista nova. Dado recusado: ErroAniversario, com todos os motivos.
export const VERSAO = "aniversarios-exemplo/1";
const CAMPOS = ["nome", "nascimento"], MAX_NOME = 120, ANO_MIN = 1900, ANO_MAX = 2999, DIA_MS = 86400000;

export class ErroAniversario extends Error {
  constructor(problemas) { super(problemas.join("; ")); this.name = "ErroAniversario"; this.problemas = problemas; }
}
const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const limpo = (x) => x.normalize("NFC").trim().replace(/\s+/g, " ");
const chave = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();   // sem acento nem maiúscula
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const porNome = (a, b) => comparar(chave(a.nome), chave(b.nome)) || a.id - b.id;

const bissexto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
const diasNoMes = (a, m) => [31, bissexto(a) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
// "AAAA-MM-DD", ou "--MM-DD" quando o ano não é conhecido (aí 29/02 é aceito). Devolve null se a data não existe.
function lerData(x, semAno = false) {
  const r = typeof x === "string" && /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(x); if (!r) return null;
  const ano = r[1] === "-" ? null : Number(r[1]), mes = Number(r[2]), dia = Number(r[3]);
  if (ano === null ? !semAno : ano < ANO_MIN || ano > ANO_MAX) return null;
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasNoMes(ano ?? 2000, mes) ? { ano, mes, dia } : null;
}
const dois = (n) => String(n).padStart(2, "0");
const emDias = (a, m, d) => Date.UTC(a, m - 1, d) / DIA_MS;

function normalizar(dados) {
  if (!obj(dados)) throw new ErroAniversario(["pessoa: esperado um objeto"]);
  const p = [], c = {};
  for (const k of Object.keys(dados)) if (!CAMPOS.includes(k)) p.push(`${k}: campo desconhecido`);
  if (typeof dados.nome !== "string" || !limpo(dados.nome)) p.push("nome: obrigatório, em texto");
  else { c.nome = limpo(dados.nome); if (c.nome.length > MAX_NOME) p.push(`nome: no máximo ${MAX_NOME} caracteres`); }
  if (lerData(dados.nascimento, true)) c.nascimento = dados.nascimento;
  else p.push(`nascimento: data que exista, AAAA-MM-DD (${ANO_MIN} a ${ANO_MAX}) ou --MM-DD sem o ano`);
  if (p.length) throw new ErroAniversario(p);
  return c;
}
// Repetido = mesmo nome (sem ligar para acento e maiúscula) com o mesmo nascimento. Homônimos com datas diferentes podem.
const repetidos = (pessoas, c) => pessoas.filter((o) => o.id !== c.id && o.nascimento === c.nascimento && chave(o.nome) === chave(c.nome)).map((o) => `mesmo nome e nascimento da pessoa ${o.id} (${o.nome})`);

export const nova = () => ({ versao: VERSAO, proximo: 1, pessoas: [] });

export function conferir(lista) {
  if (!obj(lista) || lista.versao !== VERSAO || !Array.isArray(lista.pessoas)) return { ok: false, problemas: ["lista: formato ou versão desconhecida"] };
  const problemas = [], ids = new Set(), vistos = [];
  lista.pessoas.forEach((c, i) => {
    const n = `pessoas[${i}]`;
    if (!obj(c)) return problemas.push(`${n}: esperado um objeto`);
    const { id, ...dados } = c;
    if (!Number.isSafeInteger(id) || id < 1) problemas.push(`${n}: id inválido`);
    else if (ids.has(id)) problemas.push(`${n}: id repetido ${id}`);
    ids.add(id);
    try {
      const certo = normalizar(dados);
      if (dados.nome !== certo.nome) problemas.push(`${n}: nome fora do padrão guardado`);
      problemas.push(...repetidos(vistos, { ...certo, id: null }).map((x) => `${n}: ${x}`));
      vistos.push({ ...certo, id });
    } catch (e) { if (!(e instanceof ErroAniversario)) throw e; problemas.push(...e.problemas.map((x) => `${n}: ${x}`)); }
  });
  if (!Number.isSafeInteger(lista.proximo) || lista.proximo < 1 || [...ids].some((id) => id >= lista.proximo)) problemas.push("proximo: tem de ser maior que todos os ids");
  return { ok: !problemas.length, problemas };
}
function abrir(lista) {
  const r = conferir(lista); if (!r.ok) throw new ErroAniversario(["a lista de partida não confere", ...r.problemas]);
  return structuredClone(lista);
}
function achar(l, id) {
  const i = l.pessoas.findIndex((c) => c.id === id); if (i < 0) throw new ErroAniversario([`pessoa ${id} não existe`]);
  return i;
}
function semRepetir(l, c) { const p = repetidos(l.pessoas, c); if (p.length) throw new ErroAniversario(p); return c; }

export function adicionar(lista, dados) {
  const l = abrir(lista), c = semRepetir(l, { id: l.proximo, ...normalizar(dados) });
  l.pessoas.push(c); l.proximo++;   // o id de uma pessoa removida nunca volta a ser usado
  return { lista: l, pessoa: { ...c } };
}
export function alterar(lista, id, mudancas) {
  const l = abrir(lista), i = achar(l, id); if (!obj(mudancas)) throw new ErroAniversario(["mudanças: esperado um objeto"]);
  const { id: _, ...atual } = l.pessoas[i], c = semRepetir(l, { id, ...normalizar({ ...atual, ...mudancas }) });
  l.pessoas[i] = c; return { lista: l, pessoa: { ...c } };
}
export function remover(lista, id) { const l = abrir(lista), [pessoa] = l.pessoas.splice(achar(l, id), 1); return { lista: l, pessoa }; }

export function doMes(lista, mes) {
  const l = abrir(lista); if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new ErroAniversario(["mês: número de 1 a 12"]);
  const dia = (c) => lerData(c.nascimento, true).dia;
  return l.pessoas.filter((c) => lerData(c.nascimento, true).mes === mes).sort((a, b) => dia(a) - dia(b) || porNome(a, b));
}
// Quem nasceu em 29/02 aparece em 28/02 nos anos comuns. O dia do próprio nascimento não conta como aniversário.
export function proximos(lista, hoje, dias = 30) {
  const l = abrir(lista), h = lerData(hoje), p = [];
  if (!h) p.push(`hoje: data que exista, AAAA-MM-DD (${ANO_MIN} a ${ANO_MAX})`);
  if (!Number.isInteger(dias) || dias < 0 || dias > 365) p.push("dias: número inteiro de 0 a 365");
  if (p.length) throw new ErroAniversario(p);
  const inicio = emDias(h.ano, h.mes, h.dia), saida = [];
  for (const c of l.pessoas) {
    const n = lerData(c.nascimento, true);
    for (const ano of [h.ano, h.ano + 1]) {
      const dia = Math.min(n.dia, diasNoMes(ano, n.mes)), faltam = emDias(ano, n.mes, dia) - inicio;
      if (faltam < 0 || (n.ano !== null && ano <= n.ano)) continue;
      if (faltam <= dias) saida.push({ id: c.id, nome: c.nome, data: `${ano}-${dois(n.mes)}-${dois(dia)}`, faltam, idade: n.ano === null ? null : ano - n.ano });
      break;   // só o próximo aniversário de cada pessoa
    }
  }
  return saida.sort((a, b) => a.faltam - b.faltam || porNome(a, b));
}
