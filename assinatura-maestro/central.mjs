// Central de verdade (D7): liga a tela às rotas /pts/v1/maestro/* do D4 (8c5430d), com o login e a passkey do Renato. Só central.html carrega este arquivo.
// Endereço: central.html?tarefa=TSK-…&demanda=DM-…&tela=pasta/arquivo.html&largura=1280      Tarefa sem tela: relatorio=pasta/arquivo.json no lugar de tela.
// O endereço não decide nada: o servidor monta o que aparece a partir da Central e do GitHub, e recusa dado que não seja o da tarefa.
import { ligarMaestro } from "../rota-aprovacao-d4/cliente/porta-maestro.mjs";
import { montarDecisaoTecnica } from "../decisao-segura-d4/cliente/decisao-tecnica-cliente.mjs";
import { sha256 } from "./contrato-d4/decisao-cliente.mjs";
import { assinarComPasskey } from "./assinador-passkey.mjs";
const API = "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml", EU = "assinatura-maestro/central.html", VOLTA = "maestro_volta", TENTOU = "maestro_login_em", LINK = "maestro_link:";
const $ = (id) => document.getElementById(id), nunca = () => new Promise(() => {});
// armazenamento bloqueado não impede a decisão: só se perde a comodidade
const guardar = (onde, k, v) => { try { v === null ? onde.removeItem(k) : onde.setItem(k, v); } catch (_) { /* sem espaço ou bloqueado */ } }, lido = (onde, k) => { try { return onde.getItem(k); } catch (_) { return null; } };
const CAMINHO = /^(?=.{1,200}$)[\w-][\w.-]*(\/[\w-][\w.-]*)*\.(html|json)$/;

/** os dados da decisão, ou null se faltar algum */
export function lerEndereco(busca, lembrado = null) {
  const q = new URLSearchParams(busca), tarefa = q.get("tarefa")?.trim() ?? "", ok = /^TSK-\d{8}-[0-9A-Z]{6}$/.test(tarefa), x = q.has("demanda") ? null : ok && lembrado?.(tarefa);
  const demanda = x?.demanda ?? q.get("demanda")?.trim() ?? "", arquivo = x?.arquivo ?? (q.get("relatorio") ?? q.get("tela") ?? "").trim(), largura = Number(x?.largura ?? q.get("largura") ?? 1280);
  return { tarefa, demanda, arquivo, largura, tecnica: arquivo.endsWith(".json"),
    completo: ok && /^[A-Za-z0-9][\w.-]{2,79}$/.test(demanda) && CAMINHO.test(arquivo) && Number.isInteger(largura) && largura >= 320 && largura <= 2560 };
}
const lembrado = (t) => { try { return JSON.parse(lido(localStorage, LINK + t)); } catch (_) { return null; } };

/** sem login nesta aba, ou com ele vencido: entra pelo Painel de Homologação e volta para a mesma decisão */
function entrar() { guardar(sessionStorage, VOLTA, location.search); guardar(sessionStorage, TENTOU, String(Date.now())); guardar(sessionStorage, "sol_sessao", null); location.replace("../homologacao.html?voltar=" + EU); return nunca(); }
const sessao = () => { try { return JSON.parse(lido(sessionStorage, "sol_sessao"))?.access_token ?? null; } catch (_) { return null; } };

function pedirDados(d) {
  $("dados").hidden = false; $("as").hidden = true;
  $("dTarefa").value = d.tarefa; $("dDemanda").value = d.demanda; $("dArquivo").value = d.arquivo;
  $("dados").onsubmit = (ev) => {
    ev.preventDefault(); const arquivo = $("dArquivo").value.trim(), q = new URLSearchParams({ tarefa: $("dTarefa").value.trim(), demanda: $("dDemanda").value.trim(), [arquivo.endsWith(".json") ? "relatorio" : "tela"]: arquivo, largura: d.largura || 1280 });
    if (lerEndereco("?" + q).completo) location.search = q; else $("dFalha").textContent = "Confira os três campos: a tarefa começa com TSK, e o arquivo termina em .html ou .json.";
  };
  return nunca();
}

export async function ligar() {
  let busca = location.search; if (!busca) { busca = lido(sessionStorage, VOLTA) ?? ""; if (busca) history.replaceState(null, "", busca); } guardar(sessionStorage, VOLTA, null);
  if (!sessao()) return entrar();
  const d = lerEndereco(busca, lembrado); if (!d.completo) return pedirDados(d);
  // login recusado: pede de novo uma vez. Se recusar logo depois de entrar, o motivo aparece na tela em vez de um vai e volta sem fim
  const buscar = async (...a) => { const r = await fetch(...a); if (r.status === 401 && Date.now() - Number(lido(sessionStorage, TENTOU) ?? 0) > 60e3) return entrar(); return r; };
  const { porta, depois, assinar, chamar } = ligarMaestro({ url: API, sessao, tarefa: d.tarefa, assinar: assinarComPasskey, buscar }), T = "/pts/v1/maestro/tecnica/";
  const abrir = d.tecnica ? (p) => chamar("POST", T + "apresentar", { tarefa: p.tarefa, demanda: p.demanda, relatorio: d.arquivo }) : porta.apresentar;
  porta.apresentar = async (p) => { const r = await abrir(p); if (r.status === 201) guardar(localStorage, LINK + d.tarefa, JSON.stringify({ demanda: d.demanda, arquivo: d.arquivo, largura: d.largura })); return r; };
  if (d.tecnica) porta.decidir = (corpo) => chamar("POST", T + "decisoes", corpo);
  let titulo = null; try { const r = await chamar("GET", "/pts/v1/painel/tarefas/" + d.tarefa); titulo = r.status === 200 ? r.corpo.titulo : null; } catch (_) { /* o título é só apresentação */ }
  return { porta, depois, assinar, tarefa: d.tarefa, demanda: d.demanda, tela: d.arquivo, largura: d.largura, agora: Date.now, titulo: titulo || d.demanda,
    ...(d.tecnica ? { contrato: { montarDecisao: ({ valores: _, ...x }) => montarDecisaoTecnica(x), conferirTelas: async (a) => { if (await sha256(a.relatorio.texto) !== a.conteudo.relatorio.apresentado_sha256) throw new Error("relatório alterado no caminho: abra de novo"); } } } : {}) };
}
