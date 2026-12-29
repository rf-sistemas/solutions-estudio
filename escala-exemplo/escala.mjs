// Escala de trabalho de EXEMPLO (laboratório, dados fictícios). Funções puras: sem rede, banco, relógio, sorteio ou gravação.
//   gerar(config)                                     → escala (mesma entrada, mesma saída)
//   conferir(config, escala)                          → { ok, problemas } (refaz as contas; não confia no que a escala diz)
//   trocar(config, escala, { data, turno, sai, entra }) → escala nova, ou erro se a troca quebrar uma regra
export const VERSAO = "escala-exemplo/1";
export const REGRAS = Object.freeze({ descansoHoras: 11, maxHoras7Dias: 48 });   // valores de exemplo, não orientação trabalhista
const DIA = 86400000, HORA = 3600000;

export class ErroEscala extends Error {
  constructor(problemas) { super(problemas.join("; ")); this.name = "ErroEscala"; this.problemas = problemas; }
}
const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const inteiro = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const idOk = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(x);
const dataOk = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x + "T00:00:00Z")) && new Date(x + "T00:00:00Z").toISOString().slice(0, 10) === x;
const ms = (data) => Date.parse(data + "T00:00:00Z");
const datas = (c) => Array.from({ length: c.dias }, (_, i) => new Date(ms(c.inicio) + i * DIA).toISOString().slice(0, 10));
const minutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export function validar(config) {
  if (!obj(config)) return ["configuração: esperado um objeto"];
  const p = [], c = config, r = { ...REGRAS, ...(obj(c.regras) ? c.regras : {}) };
  if (!dataOk(c.inicio)) p.push("inicio: data AAAA-MM-DD válida");
  if (!inteiro(c.dias, 1, 366)) p.push("dias: inteiro de 1 a 366");
  if (c.regras !== undefined && !obj(c.regras)) p.push("regras: esperado um objeto");
  for (const k of Object.keys(r)) if (!Object.hasOwn(REGRAS, k)) p.push(`regras.${k}: regra desconhecida`);
  if (!inteiro(r.descansoHoras, 0, 72)) p.push("regras.descansoHoras: inteiro de 0 a 72");
  if (!inteiro(r.maxHoras7Dias, 1, 168)) p.push("regras.maxHoras7Dias: inteiro de 1 a 168");
  const lista = (nome, max, cada) => {
    if (!Array.isArray(c[nome]) || !c[nome].length || c[nome].length > max) return p.push(`${nome}: lista de 1 a ${max}`);
    const vistos = new Set();
    c[nome].forEach((x, i) => {
      if (!obj(x) || !idOk(x.id)) return p.push(`${nome}[${i}].id: 1 a 40 letras sem acento, números, _ ou -`);
      if (vistos.has(x.id)) p.push(`${nome}: id repetido ${x.id}`);
      vistos.add(x.id); cada(x, `${nome}.${x.id}`);
    });
  };
  lista("turnos", 12, (t, n) => {
    if (typeof t.inicio !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.inicio)) p.push(`${n}.inicio: HH:MM`);
    if (!inteiro(t.horas, 1, 24)) p.push(`${n}.horas: inteiro de 1 a 24`);
    if (!inteiro(t.vagas, 1, 200)) p.push(`${n}.vagas: inteiro de 1 a 200`);
  });
  lista("pessoas", 200, (x, n) => {
    if (x.ausencias !== undefined && (!Array.isArray(x.ausencias) || !x.ausencias.every(dataOk))) p.push(`${n}.ausencias: lista de datas AAAA-MM-DD`);
  });
  return p;
}
function preparar(config) {
  const p = validar(config); if (p.length) throw new ErroEscala(p);
  return { regras: { ...REGRAS, ...config.regras }, turnos: [...config.turnos].sort((a, b) => minutos(a.inicio) - minutos(b.inicio) || (a.id < b.id ? -1 : 1)) };
}
const plantao = (data, t) => { const ini = ms(data) + minutos(t.inicio) * 60000; return { data, turno: t.id, horas: t.horas, ini, fim: ini + t.horas * HORA }; };
// Ausência vale para todo dia que o turno toca: quem falta no dia 2 não vira a noite do dia 1 para o 2.
const ausente = (pessoa, p) => (pessoa.ausencias || []).some((a) => ms(a) < p.fim && ms(a) + DIA > p.ini);

export function gerar(config) {
  const { regras, turnos } = preparar(config);
  const gente = config.pessoas.map((x, ordem) => ({ x, ordem, horas: 0, feitos: [] }));
  const atribuicoes = [], faltas = [];
  for (const data of datas(config)) for (const t of turnos) {
    const p = plantao(data, t);
    // Os plantões são montados em ordem de início; por isso basta olhar para trás.
    const cabe = (g) => !ausente(g.x, p) && g.feitos.every((f) => p.ini - f.fim >= regras.descansoHoras * HORA)
      && g.feitos.filter((f) => ms(data) - ms(f.data) < 7 * DIA).reduce((s, f) => s + f.horas, t.horas) <= regras.maxHoras7Dias;
    const ultimo = (g) => (g.feitos.length ? g.feitos.at(-1).fim : -Infinity);
    const escolhidos = gente.filter(cabe).sort((a, b) => a.horas - b.horas || (ultimo(a) === ultimo(b) ? a.ordem - b.ordem : ultimo(a) - ultimo(b))).slice(0, t.vagas);
    for (const g of escolhidos) { g.horas += t.horas; g.feitos.push(p); }
    atribuicoes.push({ data, turno: t.id, pessoas: escolhidos.map((g) => g.x.id) });
    if (escolhidos.length < t.vagas) faltas.push({ data, turno: t.id, vagas: t.vagas - escolhidos.length });
  }
  return { versao: VERSAO, completa: !faltas.length, atribuicoes, faltas, horas: Object.fromEntries(gente.map((g) => [g.x.id, g.horas])) };
}

// ok = nenhuma regra quebrada e contas certas. Vaga aberta declarada em "faltas" não é erro: aparece em "completa".
export function conferir(config, escala) {
  const { regras, turnos } = preparar(config), problemas = [];
  if (!obj(escala) || escala.versao !== VERSAO || !Array.isArray(escala.atribuicoes) || !Array.isArray(escala.faltas) || !obj(escala.horas)) return { ok: false, problemas: ["escala: formato ou versão desconhecida"] };
  const chave = (a) => `${a?.data} ${a?.turno}`, porChave = new Map(), pessoas = new Map(config.pessoas.map((x) => [x.id, { x, plantoes: [] }]));
  for (const a of escala.atribuicoes) {
    if (porChave.has(chave(a))) problemas.push(`${chave(a)}: turno repetido`);
    porChave.set(chave(a), a);
  }
  const faltas = [];
  for (const data of datas(config)) for (const t of turnos) {
    const k = `${data} ${t.id}`, a = porChave.get(k); porChave.delete(k);
    if (!a || !Array.isArray(a.pessoas)) { problemas.push(`${k}: turno sem registro`); continue; }
    if (new Set(a.pessoas).size !== a.pessoas.length) problemas.push(`${k}: pessoa repetida`);
    if (a.pessoas.length > t.vagas) problemas.push(`${k}: mais pessoas que vagas`);
    if (a.pessoas.length < t.vagas) faltas.push(`${k} ${t.vagas - a.pessoas.length}`);
    for (const id of new Set(a.pessoas)) {
      const g = pessoas.get(id); if (!g) { problemas.push(`${k}: pessoa desconhecida ${id}`); continue; }
      const p = plantao(data, t); g.plantoes.push(p);
      if (ausente(g.x, p)) problemas.push(`${k}: ${id} está ausente`);
    }
  }
  for (const k of porChave.keys()) problemas.push(`${k}: turno fora da configuração`);
  for (const [id, { plantoes: l }] of pessoas) {
    l.sort((a, b) => a.ini - b.ini);
    for (let i = 1; i < l.length; i++) if (l[i].ini - l[i - 1].fim < regras.descansoHoras * HORA) problemas.push(`${l[i].data} ${l[i].turno}: ${id} com menos de ${regras.descansoHoras} h de descanso`);
    for (const a of new Set(l.map((x) => x.data))) {
      const soma = l.filter((x) => ms(x.data) >= ms(a) && ms(x.data) < ms(a) + 7 * DIA).reduce((s, x) => s + x.horas, 0);
      if (soma > regras.maxHoras7Dias) problemas.push(`${a}: ${id} com ${soma} h em 7 dias (máximo ${regras.maxHoras7Dias})`);
    }
    if (escala.horas[id] !== l.reduce((s, x) => s + x.horas, 0)) problemas.push(`horas de ${id} não batem`);
  }
  for (const id of Object.keys(escala.horas)) if (!pessoas.has(id)) problemas.push(`horas de pessoa desconhecida ${id}`);
  if (escala.faltas.map((f) => `${chave(f)} ${f?.vagas}`).sort().join("|") !== faltas.sort().join("|")) problemas.push("faltas declaradas não batem com as vagas abertas");
  if (escala.completa !== !faltas.length) problemas.push("completa não bate com as vagas abertas");
  return { ok: !problemas.length, problemas };
}

export function trocar(config, escala, pedido) {
  const antes = conferir(config, escala); if (!antes.ok) throw new ErroEscala(["a escala de partida não confere", ...antes.problemas]);
  const { data, turno, sai, entra } = obj(pedido) ? pedido : {};
  const nova = structuredClone(escala), a = nova.atribuicoes.find((x) => x.data === data && x.turno === turno);
  if (!a) throw new ErroEscala([`${data} ${turno}: turno não existe`]);
  if (!a.pessoas.includes(sai)) throw new ErroEscala([`${sai} não está em ${data} ${turno}`]);
  if (!config.pessoas.some((x) => x.id === entra)) throw new ErroEscala([`pessoa desconhecida ${entra}`]);
  const h = config.turnos.find((t) => t.id === turno).horas;
  a.pessoas[a.pessoas.indexOf(sai)] = entra; nova.horas[sai] -= h; nova.horas[entra] += h;
  const depois = conferir(config, nova); if (!depois.ok) throw new ErroEscala(depois.problemas);
  return nova;
}
