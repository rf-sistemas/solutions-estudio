// MAESTRO/1 · núcleo de conferência dos eventos de coordenação D1 ⇄ D2 ⇄ D3 (Demanda 21, IAP Maestro Fase A, etapa 1).
// Ordem: ORD-20261215-J7T0CLJD (homologação). Referência executável do contrato protocolo/maestro/CONTRATO-MAESTRO-1.md.
//
// Puro: sem rede, sem banco, sem segredo, sem dependências (só node:crypto / WebCrypto). NÃO implementa o Maestro:
// só diz se um evento cumpre o contrato e qual escrita PTS ele geraria. Quem transporta continua sendo a ponte v2 + pts-hml.
//
// Reaproveita (não duplica):
//   • ORD/1 (custodia/ordens-core.mjs) — a ordem é conferida lá; aqui só se exige o resultado (pode_executar) e se liga o evento a ela;
//   • PTS 1.2 (protocolo/pts-1.2.schema.json) — blocos evidencias/testes/custo, regras R-PTS-01/02/03/06/09/10, seq_esperada;
//   • ponte v2 (ponte/v2/chaves/*.json) — identidade Ed25519 e impressão;
//   • fila/comunicação (entrega/ord-20261214-sew4k2em) — id determinístico (C1) e idempotência por chave (F4), mesmas regras.
//
// Regras M1..M14 (nomes usados nos testes e no contrato):
//  M1 schema MAESTRO/1          M2 id determinístico            M3 números sem expoente (canônico único)
//  M4 ligado a ordem válida      M5 identidade/assinatura         M6 papéis (executor x revisor, R-PTS-02/09)
//  M7 destino e emissor ativos (D2 desligado por padrão)         M8 alvo = ramo da própria ordem, repositório permitido
//  M9 entrega com testes que passaram (R-PTS-03)                  M10 parecer coerente com os achados
//  M11 correção responde a TODO achado exigido, ciclo ≤ limite    M12 P0.3 leitura antes da escrita (estado não mudou)
//  M13 limites de volume/tamanho                                  M14 custo medido e dentro do teto (padrão US$ 0)
import { createHash, webcrypto } from "node:crypto";

export const VERSAO = "MAESTRO/1";
export const LIMITES_PADRAO = Object.freeze({
  leituraMaxMs: 5 * 60_000,       // M12: leitura com mais de 5 min não vale para escrever
  folgaFuturoMs: 60_000,
  eventosMaxPorOrdem: 30,         // M13
  bytesMax: 20_000,               // M13: igual ao limite de pedido da ponte v2
  ciclosMax: 3,                   // M11: igual a limite_auditoria do contrato de acionamento
  tetoUsdPorOrdem: 0,             // M14: sem despesa nova
});
export const PAPEIS_PADRAO = Object.freeze({ revisor: "desenvolvedor-3" });
export const DESTINOS_PADRAO = Object.freeze(["dev1-claude", "desenvolvedor-3", "joana", "central", "renato"]); // D2 fora até autorização
export const REPOSITORIOS_PADRAO = Object.freeze(["rf-sistemas/solutions-estudio"]);
// D3-M3 (nota 131): impedimento só do executor da ordem ou de quem coordena (central/joana/renato) — nunca de terceiro em ordem alheia.
export const AUTORIDADES_IMPEDIMENTO_PADRAO = Object.freeze(["central", "joana", "renato"]);

const sha = (s) => createHash("sha256").update(s).digest("hex");
export const sha256hex = sha;

/** Canônico profundo: chaves em ordem de ponto de código, sem espaços. Para objeto raso é idêntico a canonicoOrdem (ORD/1). */
export function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  const ks = Object.keys(v).filter((k) => v[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return "{" + ks.map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

/** M2: id = MEV- + 24 hex do sha256 do canônico sem id, em e integridade (o mesmo conteúdo reenviado tem o mesmo id). */
export function idDoEvento(ev) {
  const { id, em, integridade, ...resto } = ev;
  return "MEV-" + sha(canon(resto)).slice(0, 24);
}
export const textoAssinado = (ev) => { const { integridade, ...resto } = ev; return canon(resto); };

// ------------------------------------------------------------------ validador JSON Schema (subconjunto usado no schema)
// Palavras suportadas: type, const, enum, required, properties, additionalProperties(false), items, minItems, maxItems,
// minLength, maxLength, pattern, minimum, maximum, $ref (#/$defs/...), allOf, if/then. Palavra desconhecida = erro (não ignora).
const SUPORTADAS = new Set(["$schema", "$id", "title", "description", "type", "const", "enum", "required", "properties", "additionalProperties",
  "items", "minItems", "maxItems", "minLength", "maxLength", "pattern", "minimum", "maximum", "$ref", "allOf", "if", "then", "$defs", "examples", "default"]);
const tipoDe = (v) => v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
export function validarSchema(raiz, valor) {
  const erros = [];
  const res = (ref) => { if (!ref.startsWith("#/$defs/")) throw new Error("$ref não suportado: " + ref); const d = raiz.$defs[ref.slice(8)]; if (!d) throw new Error("$ref ausente: " + ref); return d; };
  const val = (s, v, cam) => {
    for (const k of Object.keys(s)) if (!SUPORTADAS.has(k)) throw new Error(`palavra de schema não suportada: ${k} em ${cam}`);
    if (s.$ref) val(res(s.$ref), v, cam);
    if (s.type) { const ts = [].concat(s.type), t = tipoDe(v); if (!ts.includes(t) && !(t === "integer" && ts.includes("number"))) { erros.push(`${cam}: tipo ${t}, esperado ${ts.join("|")}`); return; } }
    if ("const" in s && canon(v) !== canon(s.const)) erros.push(`${cam}: deve ser ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.some((x) => canon(x) === canon(v))) erros.push(`${cam}: fora de ${s.enum.join("|")}`);
    if (typeof v === "string") {
      if (s.minLength != null && [...v].length < s.minLength) erros.push(`${cam}: curto`);
      if (s.maxLength != null && [...v].length > s.maxLength) erros.push(`${cam}: longo`);
      if (s.pattern && !new RegExp(s.pattern, "u").test(v)) erros.push(`${cam}: formato`);
    }
    if (typeof v === "number") {
      if (s.minimum != null && v < s.minimum) erros.push(`${cam}: menor que ${s.minimum}`);
      if (s.maximum != null && v > s.maximum) erros.push(`${cam}: maior que ${s.maximum}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems != null && v.length < s.minItems) erros.push(`${cam}: poucos itens`);
      if (s.maxItems != null && v.length > s.maxItems) erros.push(`${cam}: itens demais`);
      if (s.items) v.forEach((x, i) => val(s.items, x, `${cam}[${i}]`));
    }
    if (tipoDe(v) === "object") {
      for (const r of s.required || []) if (!(r in v)) erros.push(`${cam}.${r}: obrigatório`);
      const ps = s.properties || {};
      for (const [k, x] of Object.entries(v)) {
        if (ps[k]) val(ps[k], x, `${cam}.${k}`);
        else if (s.additionalProperties === false) erros.push(`${cam}.${k}: campo não previsto`);
      }
    }
    for (const sub of s.allOf || []) val(sub, v, cam);
    if (s.if) { const antes = erros.length; val(s.if, v, cam); const passou = erros.length === antes; erros.length = antes; if (passou && s.then) val(s.then, v, cam); }
  };
  val(raiz, valor, "$");
  return erros;
}

// ------------------------------------------------------------------ assinatura Ed25519 (chave pública PEM do arquivo da ponte)
const S = webcrypto.subtle;
const pemParaDer = (pem) => Uint8Array.from(Buffer.from(String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64"));
const b64u = (b) => Buffer.from(b).toString("base64url");
export const impressaoDe = (pem) => sha(Buffer.from(pemParaDer(pem))).slice(0, 32);
export async function conferirAssinatura(pem, texto, assinatura) {
  try {
    const k = await S.importKey("spki", pemParaDer(pem), { name: "Ed25519" }, false, ["verify"]);
    return await S.verify({ name: "Ed25519" }, k, Buffer.from(assinatura, "base64url"), new TextEncoder().encode(texto));
  } catch { return false; }
}
/** Só para testes e exemplos sintéticos: assina com uma CryptoKey privada Ed25519. */
export async function assinar(ev, chavePrivada, identidade, impressao) {
  const sem = { ...ev, integridade: undefined }; delete sem.integridade;
  const comId = { ...sem, id: idDoEvento(sem) };
  const ass = b64u(new Uint8Array(await S.sign({ name: "Ed25519" }, chavePrivada, new TextEncoder().encode(textoAssinado(comId)))));
  return { ...comId, integridade: { alg: "Ed25519", identidade, impressao, assinatura: ass } };
}

// ------------------------------------------------------------------ conferência completa (M1..M14). Não grava nada (zero toques).
const temExpoente = (v) => v !== null && typeof v === "object" ? Object.values(v).some(temExpoente) : typeof v === "number" && (!Number.isFinite(v) || /e/i.test(String(v)));
// D3-M1 (nota 131): instante só vale se o regex do schema casar, Date.parse for finito E a ida-e-volta ISO devolver os mesmos
// campos (o V8 aceita 2026-02-30 e 24:00 e "rola" a data). Instante inválido = NaN, e quem compara tempo recusa (fail-closed).
const RE_INSTANTE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]{1,3}))?Z$/;
export function instanteMs(iso) {
  const m = typeof iso === "string" ? RE_INSTANTE.exec(iso) : null;
  if (!m) return NaN;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return NaN;
  const d = new Date(t), msFr = m[7] ? Number(m[7].padEnd(3, "0")) : 0;
  const ok = d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() + 1 === Number(m[2]) && d.getUTCDate() === Number(m[3])
    && d.getUTCHours() === Number(m[4]) && d.getUTCMinutes() === Number(m[5]) && d.getUTCSeconds() === Number(m[6]) && d.getUTCMilliseconds() === msFr;
  return ok ? t : NaN;
}
const ms = instanteMs;

/**
 * ctx = {
 *   schema,                                  // maestro-1.schema.json já lido
 *   ordem: { codigo, tarefa, para, tipo, pode_executar },     // saída da ponte {"acao":"ordens"} (conferida por ordens-core)
 *   leituraAtual: { tarefa_proximo_seq, ordem_estado, estado_sha256 },  // o que o registro diz AGORA (P0.3)
 *   chaves: { <identidade>: { agente, assinatura_ed25519 (PEM), impressao, ativa } },
 *   referido: evento MAESTRO/1 já aceito a que este responde (em_resposta_a) ou null,
 *   ciclosReprovados: nº de pareceres reprovados já aceitos nesta ordem,
 *   eventosNaOrdem: nº de eventos já aceitos nesta ordem,
 *   custoUsdNaOrdem: soma de custo.usd já aceita nesta ordem,
 *   agora: ms, papeis, destinosAtivos, repositorios, limites
 * }
 * Devolve { ok, erros: [ "Mx: ..."], avisos: [...] }.
 */
export async function conferirEvento(ev, ctx) {
  const L = { ...LIMITES_PADRAO, ...(ctx.limites || {}) };
  const papeis = { ...PAPEIS_PADRAO, ...(ctx.papeis || {}) };
  const destinos = new Set(ctx.destinosAtivos || DESTINOS_PADRAO);
  const repos = new Set(ctx.repositorios || REPOSITORIOS_PADRAO);
  const agora = ctx.agora ?? Date.now();
  const autoridades = new Set(ctx.autoridadesImpedimento || AUTORIDADES_IMPEDIMENTO_PADRAO);
  const erros = [], avisos = [];
  const e = (m) => erros.push(m);

  // M1 schema (se falhar, o resto não é confiável)
  let se; try { se = validarSchema(ctx.schema, ev); } catch (x) { return { ok: false, erros: ["M1: " + x.message], avisos }; }
  if (se.length) return { ok: false, erros: se.map((x) => "M1: " + x), avisos };
  // D3-M1: todo instante do evento (em, leitura.lido_em, evidencias[].em) precisa existir de fato no calendário
  const instantes = (v, cam) => v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => (k === "em" || k === "lido_em") && typeof x === "string" ? [[cam + "." + k, x]] : instantes(x, cam + "." + k)) : [];
  for (const [cam, x] of instantes(ev, "$")) if (!Number.isFinite(instanteMs(x))) e(`M1: ${cam}: instante inexistente no calendário`);
  // M2 id
  if (ev.id !== idDoEvento(ev)) e("M2: id não é o sha256 do conteúdo");
  // M3 canônico único
  if (temExpoente(ev)) e("M3: número com expoente ou não finito");
  // M13 tamanho e volume
  if (Buffer.byteLength(canon(ev)) > L.bytesMax) e("M13: evento maior que " + L.bytesMax + " bytes");
  if ((ctx.eventosNaOrdem || 0) >= L.eventosMaxPorOrdem) e("M13: limite de eventos da ordem atingido");
  // M4 ordem
  const o = ctx.ordem;
  if (!o || o.pode_executar !== true) e("M4: ordem ausente ou não conferida (pode_executar ≠ true)");
  else {
    if (o.codigo !== ev.ordem) e("M4: evento de outra ordem");
    if (o.tarefa !== ev.tarefa) e("M4: tarefa diferente da tarefa da ordem");
    if (o.tipo === "informar" && ev.tipo !== "impedimento") e("M4: ordem 'informar' não gera entrega, parecer nem correção");
  }
  // M5 identidade
  const k = ctx.chaves?.[ev.integridade.identidade];
  if (!k) e("M5: identidade sem chave pública publicada");
  else {
    if (k.ativa !== true) e("M5: identidade inativa");
    // Etapa 2 (ORD-20261216-W21J101Q): revogação. Chave com revogada_em deixa de valer a partir desse instante (relógio da
    // conferência, fail-closed: revogada_em inválido ou relógio inválido também recusam). O histórico já aceito não muda.
    if (k.revogada_em != null) {
      const rv = instanteMs(k.revogada_em);
      if (!Number.isFinite(rv) || !Number.isFinite(agora) || agora >= rv) e("M5: chave revogada");
      else if (Number.isFinite(instanteMs(ev.em)) && instanteMs(ev.em) >= rv) e("M5: evento emitido depois da revogação da chave");
    }
    if (k.agente !== ev.de) e("M5: a chave é de outro agente");
    if (k.impressao !== ev.integridade.impressao || impressaoDe(k.assinatura_ed25519) !== k.impressao) e("M5: impressão não confere");
    else if (!(await conferirAssinatura(k.assinatura_ed25519, textoAssinado(ev), ev.integridade.assinatura))) e("M5: assinatura não confere");
  }
  // M6 papéis
  const executor = o?.para;
  if (ev.de === ev.para) e("M6: evento para si mesmo");
  if (["entrega", "correcao"].includes(ev.tipo)) {
    if (ev.de !== executor) e("M6: só o executor da ordem entrega ou corrige");
    if (ev.para !== papeis.revisor) e("M6: entrega e correção vão para o revisor");
  }
  if (ev.tipo === "parecer") {
    if (ev.de !== papeis.revisor) e("M6: parecer só do revisor");
    if (ev.de === executor) e("M6: revisor não pode ser o executor (R-PTS-02/R-PTS-09)");
    if (ev.para !== executor) e("M6: parecer vai para o executor");
  }
  // D3-M3: impedimento (que também gera a escrita de fase da ordem) só do executor da ordem ou de central/joana/renato
  if (ev.tipo === "impedimento" && !(executor && ev.de === executor) && !autoridades.has(ev.de)) e("M6: impedimento só do executor da ordem ou de central/joana/renato");
  // M7 destino ativo — D3-M2: vale também para o emissor (agente desligado não emite, mesmo com chave ativa)
  if (!destinos.has(ev.para)) e(`M7: destino ${ev.para} desligado`);
  if (!destinos.has(ev.de)) e(`M7: emissor ${ev.de} desligado`);
  // M8 alvo
  const alvo = ev.tipo === "correcao" ? ev.corpo.entrega.alvo : ev.corpo.alvo;
  if (alvo) {
    if (alvo.ramo !== "entrega/" + ev.ordem.toLowerCase()) e("M8: ramo não é o da ordem");
    if (!repos.has(alvo.repositorio)) e("M8: repositório fora do ambiente");
  }
  // M9 entrega (também a entrega dentro da correção)
  const ent = ev.tipo === "entrega" ? ev.corpo : ev.tipo === "correcao" ? ev.corpo.entrega : null;
  if (ent) {
    if (ent.testes.resultado !== "aprovado") e("M9: entrega exige testes aprovados (senão é impedimento)");
    if (!ent.testes.itens.length) e("M9: entrega sem itens de teste");
    if (ent.testes.itens.some((i) => i.resultado === "falha")) e("M9: entrega com item de teste em falha");
    if (!ent.evidencias.some((x) => x.tipo === "commit" && x.ref.includes(ent.alvo.commit))) e("M9: falta evidência do commit entregue");
  }
  // M10 parecer
  if (ev.tipo === "parecer") {
    const p = ev.corpo, ids = p.achados.map((a) => a.id);
    if (new Set(ids).size !== ids.length) e("M10: id de achado repetido");
    const exigidos = p.achados.filter((a) => a.correcao_exigida), bloq = p.achados.filter((a) => a.severidade === "bloqueante");
    if (p.veredito === "reprovado" && !exigidos.length) e("M10: reprovado sem achado com correção exigida");
    if (p.veredito !== "reprovado" && (exigidos.length || bloq.length)) e("M10: aprovado com achado bloqueante ou correção exigida");
    if (bloq.some((a) => !a.correcao_exigida)) e("M10: achado bloqueante sem correção exigida");
    const r = ctx.referido;
    if (!ev.em_resposta_a || !r || r.id !== ev.em_resposta_a || !["entrega", "correcao"].includes(r.tipo)) e("M10: parecer precisa responder a uma entrega ou correção aceita");
    else { const ra = r.tipo === "correcao" ? r.corpo.entrega.alvo : r.corpo.alvo; if (canon(ra) !== canon(p.alvo)) e("M10: parecer sobre outro commit"); }
  }
  // M11 correção
  if (ev.tipo === "correcao") {
    const r = ctx.referido;
    if (!r || r.id !== ev.em_resposta_a || r.tipo !== "parecer" || r.corpo.veredito !== "reprovado") e("M11: correção precisa responder a um parecer reprovado aceito");
    else {
      const exig = new Set(r.corpo.achados.filter((a) => a.correcao_exigida).map((a) => a.id)), todos = new Set(r.corpo.achados.map((a) => a.id));
      const atend = ev.corpo.atende.map((a) => a.achado);
      for (const x of exig) if (!atend.includes(x)) e(`M11: achado ${x} sem resposta`);
      for (const x of atend) if (!todos.has(x)) e(`M11: achado ${x} não existe no parecer`);
      if (new Set(atend).size !== atend.length) e("M11: achado respondido duas vezes");
      if (ev.corpo.entrega.alvo.commit === r.corpo.alvo.commit) e("M11: correção sem commit novo");
    }
    if (ev.corpo.ciclo !== (ctx.ciclosReprovados || 0)) e("M11: ciclo diferente do número de reprovações");
    if (ev.corpo.ciclo > L.ciclosMax) e("M11: limite de ciclos de correção — decisão do Renato");
  }
  // M12 P0.3 leitura antes da escrita
  const lido = ms(ev.leitura.lido_em), emitido = ms(ev.em), atual = ctx.leituraAtual;
  // D3-M1: fail-closed — instante inválido (ou "agora" inválido) recusa; não deixa NaN desligar as checagens de tempo
  if (!Number.isFinite(lido)) e("M12: leitura.lido_em não é instante válido");
  if (!Number.isFinite(emitido)) e("M12: em não é instante válido");
  if (!Number.isFinite(agora)) e("M12: relógio de conferência inválido");
  if (Number.isFinite(lido) && Number.isFinite(emitido) && Number.isFinite(agora)) {
    if (lido > emitido) e("M12: leitura depois da escrita");
    if (emitido - lido > L.leituraMaxMs) e("M12: leitura velha demais; ler de novo antes de escrever");
    if (emitido > agora + L.folgaFuturoMs) e("M12: evento no futuro");
  }
  if (!atual) e("M12: sem leitura atual do registro para comparar");
  else {
    if (atual.tarefa_proximo_seq !== ev.leitura.tarefa_proximo_seq || atual.estado_sha256 !== ev.leitura.estado_sha256) e("M12: o estado mudou desde a leitura; ler de novo (zero toques até lá)");
    if (atual.ordem_estado !== ev.leitura.ordem_estado) e("M12: estado da ordem mudou desde a leitura");
  }
  // M14 custo
  const c = ev.custo;
  if (c.medicao === "nao_medido") { if (c.usd !== 0) e("M14: custo não medido não pode trazer valor"); else avisos.push("M14: custo não medido (sessão do plano, sem medição por chamada)"); }
  if (c.brl != null && (c.ptax == null)) e("M14: custo em R$ sem PTAX (R-PTS-06)");
  if ((ctx.custoUsdNaOrdem || 0) + c.usd > L.tetoUsdPorOrdem) e(`M14: teto de custo da ordem (US$ ${L.tetoUsdPorOrdem}) ultrapassado`);

  return { ok: erros.length === 0, erros, avisos };
}

// ------------------------------------------------------------------ deduplicação e histórico (memória; append-only com cadeia de hash)
export function criarRegistro() {
  const porId = new Map(), porChave = new Map(), hist = [];
  return {
    /** Só chamar depois de conferirEvento ok. Devolve 'novo' | 'duplicado' | 'recusado'. */
    aceitar(ev) {
      if (porId.has(ev.id)) return { situacao: "duplicado", id: ev.id };
      const outro = porChave.get(ev.chave_idempotencia);
      if (outro && outro !== ev.id) return { situacao: "recusado", motivo: "mesma chave_idempotencia com conteúdo diferente" };
      const anterior = hist.length ? hist[hist.length - 1].hash : "0".repeat(64);
      const h = sha(anterior + ev.id);
      porId.set(ev.id, ev); porChave.set(ev.chave_idempotencia, ev.id); hist.push({ seq: hist.length + 1, id: ev.id, hash: h });
      return { situacao: "novo", id: ev.id, seq: hist.length };
    },
    obter: (id) => porId.get(id) || null,
    historico: () => hist.map((x) => ({ ...x })),
    cadeiaOk: () => hist.every((x, i) => x.hash === sha((i ? hist[i - 1].hash : "0".repeat(64)) + x.id)),
  };
}

/** Escrita PTS que o evento gera (pedidos da ponte v2). seq_esperada vem da leitura P0.3: se o registro mudou, o pts-hml responde 409. */
export function escritaPts(ev) {
  const base = `[${VERSAO} ${ev.tipo}] ${ev.ordem} ${ev.id}`;
  const det = ev.tipo === "entrega" ? ` ramo ${ev.corpo.alvo.ramo} commit ${ev.corpo.alvo.commit} testes ${ev.corpo.testes.resultado}`
    : ev.tipo === "correcao" ? ` ciclo ${ev.corpo.ciclo} commit ${ev.corpo.entrega.alvo.commit} responde ${ev.em_resposta_a}`
    : ev.tipo === "parecer" ? ` veredito ${ev.corpo.veredito} achados ${ev.corpo.achados.length} sobre ${ev.corpo.alvo.commit}`
    : ` falta: ${ev.corpo.falta} (de ${ev.corpo.de_quem})`;
  // E2-09 (nota 139): a nota NUNCA leva "para" — na central, nota com destinatário vira ordem (acionamento indireto). O destino vai no texto.
  const nota = { acao: "nota", tarefa: ev.tarefa, seq_esperada: ev.leitura.tarefa_proximo_seq, texto: (base + det + ` · destino ${ev.para} (só registro, não aciona)`).slice(0, 4000) };
  return ev.tipo === "impedimento" ? [{ acao: "fase", codigo: ev.ordem, fase: "impedimento", detalhe: ev.corpo.falta }, nota] : [nota];
}
