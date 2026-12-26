// Joana integral v1.8.3 (encaminhamento: no caminho rápido só passa a ferramenta encaminhar_desenvolvimento, quando o núcleo a oferece) · v1.8.2 (estado operacional real antes do modelo; o núcleo sabe se há ferramentas) · v1.8 (memória de longo prazo no núcleo; atender igual à v1.7) · v1.7 (continuidade: memória única e painel ampliado no núcleo; atender igual à v1.5) · atender UMA mensagem do TST com trava (D1, 21/12/2026). Núcleo (5b5eea1) sem mudança; trava da v1.1 sem mudança.
// Novo: as imagens vinculadas à mensagem são carregadas DEPOIS da reserva e entram na mesma chamada ao modelo (imagens.mjs).
import { responder } from "./nucleo.mjs";
import { carregarImagens, marcarContexto, embrulharModelo, NOTA_FALHA } from "./imagens.mjs";
export const VERSAO = "JOANA-INTEGRAL/1.8.3-r9.3-TST";
export async function atender(msg, dep) {
  const trava = (op, extra = {}) => dep.rpc("joana_integral_trava", { op, p: { protocolo: msg.protocolo, seq: msg.seq, segredo: dep.segredo, ...extra } });
  const res = await trava("reservar");
  if (!res || res.status !== 200 || !res.pode) return { feito: false, motivo: res?.motivo || `trava ${res?.status ?? "sem resposta"}` };
  // no teste, igual ao ensaio da Joana (0,9 s): sem ferramentas e até 512 tokens de saída
  const base = res.ferramentas ? dep.modelo : async function* (p) { yield* dep.modelo({ ...p, tools: (p.tools || []).filter((t) => t.name === "encaminhar_desenvolvimento"), max_output_tokens: 512 }); };
  let carga = { partes: [], notas: [], ms: 0, enviadas: 0 };
  // B-2 (D3): qualquer falha ao verificar os anexos vira nota explícita + regras — a Joana nunca responde "às cegas" sobre imagem
  try { carga = await carregarImagens(msg, dep); } catch (e) { carga = { partes: [], notas: [NOTA_FALHA], ms: 0, enviadas: 0, anteriores: 0, falhou: String(e?.message || e).slice(0, 120) }; }
  const rpc = async (fn, args) => { const x = await dep.rpc(fn, args); return fn === "joana_integral" && args?.op === "contexto" ? marcarContexto(x, msg.seq, carga) : x; };
  let r;
  // login técnico de papel joana (D4 v5.1+): vem da configuração, pela trava; sem ele, a porta v4 de hoje continua respondendo
  // v1.8.2: o núcleo sabe se há ferramentas, para não mandar o modelo usar o que não existe (e não pedir para consultar)
  try { r = await responder(msg, { ...dep, rpc, ferramentas: !!res.ferramentas, login_mcp: res.login_mcp || null, imagens: { falhou: !!carga.falhou, anexos: carga.anexos || [], antigas: carga.antigas || 0 }, modelo: embrulharModelo(base, msg.seq, carga) }); } catch (e) { r = { feito: false, motivo: String(e?.message || e) }; }
  if (r.feito || /contexto 409/.test(r.motivo || "")) await trava("concluir");
  else await trava("falhar", { motivo: r.motivo });
  return { ...r, tentativa: res.tentativa, imagens: carga.enviadas, imagens_anteriores: carga.anteriores ?? 0, ms_imagens: carga.ms, notas_imagens: carga.notas.length, erro_imagens: carga.falhou ?? null, antes_ciencia: carga.antes_ciencia ?? 0, nova_sem_anexo: carga.nova_sem_anexo ?? false };
}
