// Leitura de TESTE no formato ALTERACAO-MAESTRO/1. Commits, ordem e decisão são inventados: não descrevem nenhuma entrega real.
import { createHash } from "node:crypto";
export const sha = (t) => createHash("sha256").update(t).digest("hex");
export const COMMIT = { anterior: "a".repeat(40), p1: "b".repeat(40), p2: "c".repeat(40) };
export const tela = (fundo, altura, extra = "") => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:28px 32px;font:16px/1.5 Arial,sans-serif;color:#1F2937;background:#FFFFFF}h1{font-size:26px;margin:0 0 18px}.l{display:flex;gap:14px;align-items:center;margin:6px 0 52px}#n{width:420px;height:40px;border:1px solid #9CA3AF;border-radius:6px;padding:8px 12px}#c{width:140px;height:${altura}px;background:${fundo};color:#FFFFFF;border:0;border-radius:6px;font:700 16px Arial}table{width:100%;border-collapse:collapse}td{padding:12px 0;border-top:1px solid #E5E7EB}</style></head><body><h1>Consulta de pedidos</h1><label>Número do pedido</label><div class="l"><div id="n">PED-10</div><button id="c">Consultar</button></div><table>${["PED-1042|Loja Exemplo Centro|Em separação", "PED-1041|Mercado Modelo|Enviado", "PED-1040|Oficina Amostra|Entregue"].map((l) => `<tr>${l.split("|").map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>${extra}</body></html>`;
const versao = (commit, html) => ({ commit, html, sha256: sha(html), largura: 1000 });
export function leitura(m = {}, telaP1 = tela("#1D4ED8", 48)) {
  const t = Date.now(), em = (min) => new Date(t - min * 60e3).toISOString();
  return { formato: "ALTERACAO-MAESTRO/1", origem: "maestro", lido_em: em(0),
    demanda: { codigo: "TESTE-CONTRATO-01", titulo: "Botão Consultar azul e mais alto", tela: "Leitura de teste no formato real" },
    ciclo: { situacao: "aguardando_renato" }, anterior: versao(COMMIT.anterior, tela("#6B7280", 40)), propostas: [{ n: 1, ...versao(COMMIT.p1, telaP1) }],
    pedido: [{ seletor: "#c", nome: "Botão Consultar", propriedade: "backgroundColor" }, { seletor: "#c", nome: "Botão Consultar", propriedade: "height" }],
    parecer: { resultado: "APROVADO", ordem: "ORD-20261221-TESTE001", commit: COMMIT.p1, em: em(5) }, decisao: null, autorizacao: null,
    historico: [{ em: em(20), quem: "Maestro", texto: "Entregou a Proposta 1 (teste)." }, { em: em(5), quem: "Auditoria", texto: "Parecer aprovado (teste)." }], ...m };
}
export const registro = (resultado, commit = COMMIT.p1, min = 1) => ({ resultado, commit, por: "renato.couto", em: new Date(Date.now() - min * 60e3).toISOString(), prova: { tipo: "pts_decisao", id: 1 } });
