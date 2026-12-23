// D4 · Demanda nº 20 · segurança final (v4) — corpos que a passkey do Renato assina no Estúdio. Sem rede, sem chave, sem estado.
// Os MESMOS textos que o banco monta (sql/d4_joana_estudio.sql: autorizar_motor, autorizar_acesso, registrar_ciencia) e que a guarda do
// Motor (motor/guarda-motor.ts limitesDoCorpo) e a rota (rota/conferir-cadastro.ts) conferem. Usado pela tela assinar-estudio.html e pelos testes.
export const CADASTRO = "ESTUDIO-CADASTRO/1", MOTOR = "ESTUDIO-MOTOR-AUTORIZA/2";
export const PAPEIS = ["dono", "coordenacao", "desenvolvimento", "teste", "leitura"];
const RE_PROJ = /^[a-z0-9-]{1,40}$/, RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const RE_EM = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const erro = (m) => { throw Object.assign(new Error(m), { codigo: 422 }); };
export const agora = (ms = Date.now()) => new Date(ms).toISOString();
export const sha256hex = async (t) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
/** desafio WebAuthn = SHA-256(corpo) em bytes (o banco confere clientData.challenge = b64u(sha256(corpo))) */
export const desafio = async (corpo) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(corpo)));

export function corpoAcesso({ projeto, pessoa, papel, em = agora() }) {
  if (!RE_PROJ.test(projeto)) erro("projeto inválido"); if (!RE_UUID.test(pessoa)) erro("pessoa: uuid do login");
  if (!PAPEIS.includes(papel)) erro("papel inválido"); if (!RE_EM.test(em)) erro("hora inválida");
  return `${CADASTRO} acesso ${projeto} ${pessoa} ${papel} ${em}`;
}
export function corpoCiencia({ projeto, em = agora() }) {
  if (!RE_PROJ.test(projeto)) erro("projeto inválido"); if (!RE_EM.test(em)) erro("hora inválida");
  return `${CADASTRO} ciencia ${projeto} anexos_para_joana ${em}`;
}
/** v5 · C-2: quem decide nas demandas visuais do projeto (aprova, pede correção, aceita, revoga) */
export function corpoRevisor({ projeto, pessoa, em = agora() }) {
  if (!RE_PROJ.test(projeto)) erro("projeto inválido"); if (!RE_UUID.test(pessoa)) erro("pessoa: uuid do login"); if (!RE_EM.test(em)) erro("hora inválida");
  return `${CADASTRO} revisor ${projeto} ${pessoa} ${em}`;
}
/** autorização do Motor Claude para UM pedido e UM texto exato, 1–3 usos, 1–24 h (o Claude continua opção autorizada, nunca automática) */
export async function corpoMotor({ protocolo, projeto, texto, usos = 1, horas = 1, em = agora() }) {
  if (!RE_PROT.test(protocolo)) erro("protocolo DEM-… inválido"); if (!RE_PROJ.test(projeto)) erro("projeto inválido");
  if (projeto === "sol") erro("o projeto SOL nunca vai ao Motor pago");
  const t = String(texto ?? "").trim(); if (!t || t.length > 4000) erro("texto exato de 1 a 4000 caracteres");
  if (![1, 2, 3].includes(usos)) erro("usos de 1 a 3"); if (!(Number.isInteger(horas) && horas >= 1 && horas <= 24)) erro("validade de 1 a 24 h");
  if (!RE_EM.test(em)) erro("hora inválida");
  return `${MOTOR} ${protocolo} ${projeto} ${await sha256hex(t)} ${usos} ${horas} ${em}`;
}
const b64u = (b) => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
/** resposta de navigator.credentials.get → { credencial, autenticador, cliente, assinatura } (forma conferida pelo banco) */
export const deAssercao = (cred) => ({ credencial: b64u(cred.rawId), autenticador: b64u(cred.response.authenticatorData),
  cliente: b64u(cred.response.clientDataJSON), assinatura: b64u(cred.response.signature) });
/** parâmetros de public.estudio_joana(op, p) já com corpo e assinatura */
export function parametros(tipo, dados, corpo, assinatura) {
  const em = corpo.split(" ").pop();
  if (tipo === "acesso") return { op: "autorizar_acesso", p: { humano: "renato.couto", projeto: dados.projeto, pessoa: dados.pessoa, papel: dados.papel, em, corpo, assinatura } };
  if (tipo === "revisor") return { op: "incluir_revisor", p: { humano: "renato.couto", projeto: dados.projeto, pessoa: dados.pessoa, em, corpo, assinatura } };
  if (tipo === "ciencia") return { op: "registrar_ciencia", p: { humano: "renato.couto", projeto: dados.projeto, em, corpo, assinatura } };
  if (tipo === "motor") return { op: "autorizar_motor", p: { humano: "renato.couto", protocolo: dados.protocolo, texto: String(dados.texto).trim(), usos: dados.usos, horas: dados.horas, em, corpo, assinatura } };
  erro("tipo desconhecido");
}
/** linha SQL pronta para o Renato colar (editor SQL do HML); $j$ não pode aparecer no conteúdo */
export function sqlPronto(op, p) {
  const j = JSON.stringify(p); if (j.includes("$j$")) erro("conteúdo com $j$");
  return `select public.estudio_joana('${op}', $j$${j}$j$::jsonb);`;
}
