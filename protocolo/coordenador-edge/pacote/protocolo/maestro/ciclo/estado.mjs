// Maestro · estado entre ciclos (DS-A5, D1 21/12/2026). O estado que distribuir() devolve é salvo como JSON canônico com sha256 e
// recarregado na rodada seguinte. Arquivo adulterado, truncado ou de outra versão é RECUSADO (falha fechada: o Maestro não recomeça
// do zero por conta própria — isso reabriria demandas já entregues e duplicaria ordens). Só cálculo: quem grava o arquivo é quem chama.
import crypto from "node:crypto";
export const VERSAO_ESTADO = "MAESTRO-ESTADO/1";
const canon = (v) => Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object"
  ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",")}}` : JSON.stringify(v ?? null);
export const hashEstado = (e) => crypto.createHash("sha256").update(canon(e)).digest("hex");
export function salvarEstado(estado) {
  if (estado?.versao !== VERSAO_ESTADO) throw new Error("estado de versão desconhecida");
  return JSON.stringify({ estado, sha256: hashEstado(estado) }, null, 1);
}
export function carregarEstado(texto) {
  let o; try { o = JSON.parse(texto); } catch { throw new Error("estado ilegível (JSON inválido ou truncado)"); }
  if (!o || o.estado?.versao !== VERSAO_ESTADO) throw new Error("estado de outra versão");
  if (hashEstado(o.estado) !== o.sha256) throw new Error("estado adulterado (sha256 não confere)");
  if (!Array.isArray(o.estado.demandas) || typeof o.estado.processadas !== "object" || !Number.isInteger(o.estado.rodada)) throw new Error("estado incompleto");
  return o.estado;
}
