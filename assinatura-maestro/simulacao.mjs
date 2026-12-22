// SIMULAÇÃO (D7): Central e passkey fingidas, só na memória desta página. Dados fictícios.
// Respostas no formato do contrato do D4 @825bd24, mais situacao.publicacao do D4 @f977c0e.
import { corpoDecisao, sha256, RESULTADO } from "./contrato-d4/decisao-cliente.mjs";
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha = async (t) => new Uint8Array(await crypto.subtle.digest("SHA-256", typeof t === "string" ? new TextEncoder().encode(t) : t));
export const LARGURA = 760;
const tela = (fundo, altura) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:26px 28px 14px;font:16px/1.5 "Segoe UI",Roboto,Arial,sans-serif;color:#1F2937;background:#FFFFFF}h1{font-size:25px;margin:0 0 16px}label{font-weight:600;font-size:15px}.l{display:flex;gap:14px;align-items:center;margin:6px 0 48px}#campo{width:330px;height:40px;border:1px solid #9CA3AF;border-radius:6px;padding:7px 12px}#consultar{width:140px;height:${altura}px;background:${fundo};color:#FFFFFF;border:0;border-radius:6px;font:700 16px "Segoe UI",Roboto,Arial}table{width:100%;border-collapse:collapse}td{padding:11px 0;border-top:1px solid #E5E7EB}</style></head>
<body><h1>Consulta de pedidos</h1><label>Número do pedido</label><div class="l"><div id="campo">PED-10</div><button id="consultar">Consultar</button></div>
<table>${["PED-1042|Loja Exemplo Centro|Em separação", "PED-1041|Mercado Modelo|Enviado", "PED-1040|Oficina Amostra|Entregue"].map((l) => `<tr>${l.split("|").map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></body></html>
`;
export const PEDIDO = [{ seletor: "#consultar", nome: "Botão Consultar", propriedade: "backgroundColor" }, { seletor: "#consultar", nome: "Botão Consultar", propriedade: "height" }];

export function criarSimulacao() {
  const s = { atraso: 0, proxima: null, tarefa: "TSK-20261222-EXEMPL", demanda: "SOL20-BOTAO-01", tela: "exemplo/consulta.html" };
  const base = { commit: hex(20), html: tela("#6B7280", 40) };
  const versao = (fundo, altura) => ({ commit: hex(20), html: tela(fundo, altura), fundo, altura, parecer: { ordem: "ORD-20261222-EXEMPLO1", auditor: "auditor-de-exemplo", resultado: "APROVADO", arquivo: `exemplo/auditoria@${hex(20)}/parecer.md`, sha256: hex(32) } });
  let v, ds, ajustes, selos, usadas, seq, pub, inicio, voltas, par;
  const agora = () => Date.now() + s.atraso, iso = (t = agora()) => new Date(t).toISOString();
  const aberta = () => ds.find((d) => !d.resultado);
  const abrirDecisao = (motivo) => ds.push({ id: ++seq, motivo, resultado: null });
  function zerar() { v = versao("#1D4ED8", 48); ds = []; ajustes = []; selos = new Map(); usadas = new Map(); seq = 40; pub = inicio = null; voltas = []; s.atraso = 0; s.proxima = null; abrirDecisao("aprovacao"); }
  zerar();
  const parou = () => voltas.some((x) => x.commit === v.commit), ultima = (motivo, res) => ds.filter((d) => d.motivo === motivo && d.resultado === res).pop();
  const publicacao = () => { const a = ultima("aprovacao", "aprovada"), u = ultima("publicacao", "publicada"), au = u && a && u.id > a.id ? u : null, ok = a && vale(a), m = a && !ok ? "o código mudou depois da aprovação" : null;
    return { estado: pub ? "publicada" : !a ? "nao_aprovada" : !ok ? "invalidada" : au ? "publicacao_autorizada" : "aprovada", aprovada_em: a?.em ?? null, autorizada_em: au?.em ?? null, publicada_em: pub?.em ?? null, main: pub?.main ?? null, motivo_invalida: m }; };
  const vale = (d) => d.commit === v.commit, r = (status, corpo) => ({ status, corpo: structuredClone(corpo) }), erro = (status, e) => r(status, { erro: e });
  const demora = () => new Promise((ok) => setTimeout(ok, s.rapido ? 0 : 350));

  s.porta = {
    async situacao() { return r(200, { tarefa: s.tarefa, estado: "simulado", publicacao: publicacao(), ajustes, decisoes: ds.map((d) => ({ ...d, ...(d.motivo === "aprovacao" && d.resultado === "aprovada" ? { vigente: vale(d), motivo_invalida: vale(d) ? null : "o código mudou depois da aprovação" } : {}) })) }); },
    async conferir() { await demora(); const a = ds.filter((d) => d.motivo === "aprovacao" && d.resultado === "aprovada").pop(); if (!a) return erro(404, "não há aprovação nesta tarefa"); return r(200, { decisao: a.id, vigente: vale(a), motivo: vale(a) ? null : "o código mudou depois da aprovação" }); },
    async apresentar(p) {
      await demora(); const d = aberta(); if (!d) return erro(409, "não há decisão aberta para esta tarefa");
      if (ajustes.some((a) => a.commit === v.commit)) return erro(409, "o ajuste desta versão já foi pedido: aguarde a nova entrega");
      if (parou()) return erro(409, "esta versão foi retirada a pedido do Renato");
      const id = "APR-" + hex(16), t = agora(), previa = { id: "PRV-" + (await sha256(v.commit)).slice(0, 32), tela: p.tela, largura: p.largura, base: base.commit, sha256: await sha256(v.html), anterior_sha256: await sha256(base.html) };
      const conteudo = { formato: "DECISAO-CONTEUDO/1", tarefa: s.tarefa, projeto: "exemplo", demanda: p.demanda, ordem: "ORD-20261222-EXEMPLO0", repositorio: "exemplo/app", ramo: "entrega/exemplo", commit: v.commit, previa, parecer: v.parecer, finalidade: d.motivo, decisao: d.id, humano: "renato.couto", apresentacao: id, emitida_em: iso(t), vence_em: iso(t + 10 * 60e3) };
      const conteudo_sha256 = await sha256(JSON.stringify(conteudo)); selos.set(id, { conteudo, conteudo_sha256, usado: false });
      return r(201, { apresentacao: id, decisao: d.id, finalidade: d.motivo, conteudo, conteudo_sha256, vence_em: conteudo.vence_em, telas: { anterior: base.html, proposta: v.html }, passkey: { rp: "rf-sistemas.github.io", credencial: b64u(new TextEncoder().encode("passkey-simulada")) } });
    },
    async decidir(b) {
      await demora(); const caso = s.proxima; s.proxima = null;
      if (caso === "sem_rede") throw new Error("sem rede");
      const a = selos.get(b.apresentacao), resultado = RESULTADO[b.tipo], t = ((b.texto ?? "") + (b.valores ? " " + JSON.stringify(b.valores) : "")).trim();
      if (usadas.has(b.chave)) return usadas.get(b.chave) === JSON.stringify(b) ? r(200, { repetida: true, resultado }) : erro(409, "esta apresentação já foi usada");
      if (!a || a.usado) return erro(409, "esta apresentação já foi usada");
      const c = a.conteudo, d = aberta(); if (Date.parse(c.vence_em) <= agora()) return erro(409, "a apresentação venceu (vale 10 minutos): abra a prévia de novo");
      if (parou() || !d || d.id !== c.decisao) return erro(409, "decisão já tomada");
      if (b.commit !== v.commit) return erro(409, "o código mudou: esta prévia não é a da última entrega");
      if (b.sha256 !== c.previa.sha256 || b.conteudo_sha256 !== a.conteudo_sha256 || b.codigo !== c.demanda) return erro(409, "o que você viu não é o que o servidor apresentou: abra a prévia de novo");
      const cliente = JSON.parse(atob(b.passkey.cliente.replace(/-/g, "+").replace(/_/g, "/"))), motivo = `${t} [conteudo sha256=${a.conteudo_sha256}]`.trimStart();
      if (caso === "recusada" || cliente.challenge !== b64u(await sha(corpoDecisao({ decisao: d.id, resultado, motivo, em: b.passkey_em })))) return erro(403, "passkey recusada: a assinatura não confere");
      a.usado = true; usadas.set(b.chave, JSON.stringify(b));
      const reg = { por: "renato.couto", em: iso(), commit: v.commit };
      if (resultado === "ajuste") ajustes.push({ ...reg, texto: t, valores: b.valores });
      else { Object.assign(d, reg, { resultado }); if (resultado === "aprovada") abrirDecisao("publicacao"); }
      if (caso === "resposta_perdida") throw new Error("a resposta se perdeu");
      return r(201, { decisao: d.id, resultado, conteudo_sha256: a.conteudo_sha256 });
    },
  };
  // FORA de qualquer contrato: novo ajuste e desistência depois da aprovação. O texto assinado é só da simulação e diz isso.
  s.depois = {
    async ler() { return structuredClone({ registros: voltas, iniciada_em: inicio }); },
    async assinar(pedido) { const { rp, credencial } = { rp: "rf-sistemas.github.io", credencial: b64u(new TextEncoder().encode("passkey-simulada")) }; return { ...pedido, passkey: await (s.assinarNaTela ?? s.assinar)("SIMULACAO-SEM-CONTRATO " + JSON.stringify(pedido), { rp, credencial }) }; },
    async registrar(b) {
      await demora(); const caso = s.proxima; s.proxima = null; if (caso === "sem_rede") throw new Error("sem rede");
      if (usadas.has(b.chave)) return r(200, { repetida: true });
      if (caso === "recusada") return erro(403, "passkey recusada: a assinatura não confere");
      const a = ultima("aprovacao", "aprovada"); if (inicio || pub) return erro(409, "a publicação já começou");
      if (!a || a.id !== b.aprovacao || !vale(a) || parou()) return erro(409, "esta aprovação não vale mais");
      const d = aberta(); if (d) ds.splice(ds.indexOf(d), 1);
      usadas.set(b.chave, JSON.stringify(b)); voltas.push({ tipo: b.tipo, aprovacao: a.id, commit: a.commit, texto: b.texto, valores: b.valores, por: "renato.couto", em: iso() });
      if (caso === "resposta_perdida") throw new Error("a resposta se perdeu");
      return r(201, { tipo: b.tipo });
    },
  };
  // ações que, no uso real, acontecem do lado do Maestro
  s.versaoNova = () => { if (voltas.some((x) => x.commit === v.commit && x.tipo === "desistir")) return; const a = [...ajustes, ...voltas].find((x) => x.commit === v.commit)?.valores ?? {}, igual = !a.altura && !a.fundo; const d = aberta(); if (d) ds.splice(ds.indexOf(d), 1); v = versao(a.fundo ?? v.fundo, a.altura ?? (igual ? (v.altura === 48 ? 46 : 48) : v.altura)); pub = inicio = null; abrirDecisao("aprovacao"); };
  s.cancelarNaCentral = () => { const d = aberta(); if (d) Object.assign(d, { resultado: "cancelada", por: "central", em: iso() }); };
  const liberada = () => publicacao().estado === "publicacao_autorizada" && !parou();
  s.iniciar = () => { if (liberada()) inicio ??= iso(); };
  s.publicar = () => { if (liberada()) { s.iniciar(); pub = { main: hex(20), em: iso() }; } };
  s.vencer = () => { s.atraso += 10 * 60e3 + 1000; }; s.agora = agora; s.zerar = zerar;

  // Autenticador fingido: mesma forma da WebAuthn (autenticador ‖ SHA-256(cliente), ES256 em DER), com chave criada na hora.
  s.chavePublica = async () => { par ??= await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]); return b64u(await crypto.subtle.exportKey("spki", par.publicKey)); };
  s.assinar = async (texto, { rp, credencial }) => {
    await s.chavePublica(); const cliente = new TextEncoder().encode(JSON.stringify({ type: "webauthn.get", challenge: b64u(await sha(texto)), origin: "https://" + rp, crossOrigin: false }));
    const aut = new Uint8Array([...await sha(rp), 5, 0, 0, 0, 1]), cru = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, par.privateKey, new Uint8Array([...aut, ...await sha(cliente)])));
    const int = (n) => { let i = 0; while (i < 31 && !n[i]) i++; const x = [...n.slice(i)]; if (x[0] & 128) x.unshift(0); return [2, x.length, ...x]; }, rs = [...int(cru.slice(0, 32)), ...int(cru.slice(32))];
    return { credencial, autenticador: b64u(aut), cliente: b64u(cliente), assinatura: b64u(new Uint8Array([48, rs.length, ...rs])) };
  };
  return s;
}
