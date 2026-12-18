// K4K2A3 · F2 — pedido SOL do painel → tarefa PTS 1.2 no projeto sol (pts-hml v2.14). Tudo que toca rede/banco/segredo vem
// INJETADO (Dep), para os testes rodarem sem nada real. A rota só CRIA/LÊ tarefa sol: não emite ordem, não aciona agente,
// não chama o Motor, não publica. Publicação: piloto-sol.mjs (PUBLICACAO_SOL_LIGADA = false).
import { SOL, PEDIDO_ID, tarefaDoPedido, regrasPiloto, entregaParaTela, podePublicar, D3_EMISSOR } from "./piloto-sol.mjs";

export const EMISSOR_PAINEL = "solutions-estudio";       // quem sela (o mesmo emissor que a Joana usa; tem sol no escopo)
export const HUMANO_PEDIDO = "renato.couto";             // só o Renato pede pelo painel nesta fase
const CAMPOS = new Set(["pedido_id", "texto", "projeto", "ambiente"]);   // lista fechada: campo a mais = recusa

export type Dep = {
  api: (op: string, p: Record<string, unknown>) => Promise<any>;     // rpc pts_api (criar, tarefa)
  segredoDoEmissor: (emissor: string, chaveId: string) => Promise<string | undefined>;
  canonicoForma: (v: unknown, forma: "normalizado" | "js") => string;
  hmac: (chave: string, msg: string) => Promise<string>;
  sha256: (s: string) => Promise<string>;
  canonico: (v: unknown) => string;
  validarEnvelope: (e: unknown) => boolean;
  regras: (e: any) => string[];
  conferirSelo: (corpo: any, emissor: string, corpoTxt: string) => Promise<string | null>;
  agora: () => Date;
  github?: (ramo: string) => Promise<{ commit: string } | null>;   // GET da ponta do ramo (repositório público), só leitura
  // C4: passkey do Renato conferida pelo SERVIDOR contra a chave fixada no GitHub (custodia.ts) e registro da aprovação no PTS
  conferirPasskey?: (corpo: string, assinatura: any) => Promise<string | null>;
  gravarAprovacao?: (tarefa: string, texto: string, para: string) => Promise<{ status: number; erro?: string }>;
};
/** C4: o que a passkey assina — a tarefa, o ramo e o COMMIT exatos da entrega, com a hora (janela de 10 min contra reuso). */
export const APROV = "PTS-SOL-APROV/1";
/** C4-1: parecer do D3 numa nota — campo estruturado (quando o registro guardar) ou a 1ª linha "[D3] PARECER/1 <resultado> <commit>" */
export const PARECER_D3 = /^\[D3\] PARECER\/1 (aprovado|reprovado) ([0-9a-f]{40})(?:[ \t]|\n|$)/;
export function lerParecerD3(d: any): { resultado: string; commit: string } | null {
  if (d?.parecer && ["aprovado", "reprovado"].includes(d.parecer.resultado) && /^[0-9a-f]{40}$/.test(String(d.parecer.commit))) return { resultado: d.parecer.resultado, commit: d.parecer.commit };
  const m = PARECER_D3.exec(String(d?.texto ?? "")); return m ? { resultado: m[1], commit: m[2] } : null;
}
export function corpoAprovacaoSol(x: { tarefa: string; ramo: string; commit: string; em: string }) {
  return JSON.stringify({ v: APROV, tarefa: x.tarefa, ramo: x.ramo, commit: x.commit, em: x.em });
}
type R = { status: number; corpo: Record<string, unknown>; erro?: string };
const r = (status: number, corpo: Record<string, unknown>, erro?: string): R => ({ status, corpo, erro });

/** id da tarefa DETERMINÍSTICO pelo pedido_id: a mesma requisição repetida dá o mesmo id (replay não cria outra). */
export async function idDoPedido(sha256: (s: string) => Promise<string>, pedidoId: string, dia: string): Promise<string> {
  const h = await sha256("sol-pedido:" + pedidoId);
  const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let s = ""; for (let i = 0; i < 6; i++) s += A[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 32];
  return `TSK-${dia}-${s}`;
}

/** POST /pts/v1/painel/pedido-sol — o login do painel (loginHumano) já foi conferido pelo chamador. */
export async function pedidoSol(dep: Dep, humano: string, corpoTxt: string): Promise<R> {
  if (humano !== HUMANO_PEDIDO) return r(403, { erro: "pedido SOL pelo painel é só do Renato nesta fase" }, "humano");
  let c: any; try { c = JSON.parse(corpoTxt); } catch { return r(400, { erro: "JSON inválido" }, "json"); }
  if (!c || typeof c !== "object" || Array.isArray(c)) return r(400, { erro: "o corpo precisa ser um objeto JSON" }, "corpo");
  const extras = Object.keys(c).filter((k) => !CAMPOS.has(k));
  if (extras.length) return r(422, { erro: "campos não aceitos no pedido: " + extras.slice(0, 5).join(", ") }, "campos");   // nada de decidir/publicar/agente por aqui
  if (c.projeto !== SOL.projeto) return r(422, { erro: "a rota aceita só o projeto sol" }, "projeto");
  if (c.ambiente !== undefined && c.ambiente !== SOL.ambiente) return r(422, { erro: "só homologação" }, "ambiente");
  if (typeof c.pedido_id !== "string" || !PEDIDO_ID.test(c.pedido_id)) return r(422, { erro: "pedido_id inválido" }, "pedido_id");
  if (typeof c.texto !== "string") return r(422, { erro: "texto ausente" }, "texto");
  const agora = dep.agora(); const em = agora.toISOString().replace(/\.\d{3}Z$/, "Z");
  const id = await idDoPedido(dep.sha256, c.pedido_id, em.slice(0, 10).replaceAll("-", ""));
  const t = tarefaDoPedido({ projeto: c.projeto, texto: c.texto, pedido_id: c.pedido_id, ambiente: c.ambiente }, { id, agora: em });
  if (!t.ok) { const er: string[] = (t as any).erros || []; return r(422, { erro: "pedido recusado", detalhes: er }, er.join("; ")); }
  const env: any = t.envelope;
  env.status = { atual: "atribuida", historico: [{ em, por: "joana", seq: 1, estado: "criada" }, { em, por: "orquestrador", seq: 2, estado: "atribuida" }] };
  const rp = regrasPiloto(env); if (rp.length) return r(422, { erro: "regras do piloto", detalhes: rp }, rp.join("; "));
  const rg = dep.regras(env); if (rg.length) return r(422, { erro: "regras do PTS", detalhes: rg }, rg.join("; "));
  // selo do SERVIDOR (o navegador nunca vê a chave): SELO-PTS/1.1, forma normalizada
  const seg = await dep.segredoDoEmissor(EMISSOR_PAINEL, "k1");
  if (!seg) return r(503, { erro: "selo do servidor indisponível" }, "sem chave");
  const assinatura = await dep.hmac(seg, dep.canonicoForma(env, "normalizado"));
  const selado = { ...env, integridade: { alg: "HMAC-SHA256", emissor: EMISSOR_PAINEL, chave_id: "k1", assinatura } };
  const txt = JSON.stringify(selado);
  if (!dep.validarEnvelope(selado)) return r(422, { erro: "envelope não confere com o PTS 1.2" }, "schema");   // o schema exige o selo
  const conf = await dep.conferirSelo(selado, EMISSOR_PAINEL, txt);          // o mesmo caminho que o registro usa para quem vem de fora
  if (conf) return r(500, { erro: "selo do servidor não conferiu" }, conf);
  const idem = `sol-pedido-${c.pedido_id}`;
  const cr = await dep.api("criar", { emissor: EMISSOR_PAINEL, idem, envelope: selado, corpo_sha: await dep.sha256(dep.canonico(selado)) });
  if (cr?.status === 201 || cr?.status === 200) return r(201, { tarefa: cr.tarefa ?? id, criada: true, projeto: "sol", estado: "atribuida", pedido_id: c.pedido_id });
  if (cr?.status === 409 && cr?.tarefa) {
    // replay do mesmo pedido: devolve a MESMA tarefa; mesmo pedido_id com outro texto: conflito (nunca 2ª tarefa)
    const ex = await dep.api("tarefa", { tarefa: cr.tarefa, projetos: [SOL.projeto] });
    const mesmo = ex?.envelope?.tarefa?.chave_idempotencia === idem && ex?.envelope?.tarefa?.descricao === c.texto.trim();
    if (mesmo) return r(200, { tarefa: cr.tarefa, criada: false, ja_existia: true, projeto: "sol", estado: ex.estado, pedido_id: c.pedido_id });
    return r(409, { erro: "pedido_id já usado com outro conteúdo (ou id em uso); nada criado", tarefa: cr.tarefa }, "conflito");
  }
  return r(Number(cr?.status) || 502, { erro: cr?.erro || "registro recusou" }, cr?.erro || "registro");
}

/** GET /pts/v1/painel/sol/{tarefa} — estado REAL para a tela: eventos, evidências, entrega conferida, publicação (sempre bloqueada). */
export async function situacaoSol(dep: Dep, tarefa: string): Promise<R> {
  if (!/^TSK-\d{8}-[0-9A-Z]{6}$/.test(tarefa)) return r(422, { erro: "tarefa inválida" }, "tarefa");
  const t = await dep.api("tarefa", { tarefa, projetos: [SOL.projeto] });       // só enxerga projeto sol
  if (!t) return r(404, { erro: "tarefa sol não encontrada" }, "404");
  const evs: any[] = Array.isArray(t.eventos) ? t.eventos : [];
  const evidencias = evs.filter((e) => e.tipo === "evidencia").map((e) => ({ seq: e.seq, por: e.por, ref: e.dados?.ref, sha256: e.dados?.sha256, descricao: e.dados?.descricao }));
  // entrega estruturada (nota do executor com dados.entrega); só a do executor da tarefa vale
  const ent = [...evs].reverse().find((e) => e.dados?.entrega && e.por === t.executor);
  let tela: any = null, remoto: any = null;
  if (ent) {
    const e0 = ent.dados.entrega;
    const gh = dep.github && typeof e0?.ramo === "string" && SOL.ramo.test(e0.ramo) ? await dep.github(e0.ramo).catch(() => null) : null;
    remoto = gh ? { lido_pelo_servidor: true, ramo: e0.ramo, commit: gh.commit } : null;
    const ord = String(e0?.ramo || "").replace(/^entrega\//, "").toUpperCase();
    const v: any = entregaParaTela({ ...e0, commit_remoto: gh?.commit }, ord);
    tela = v.ok ? { ok: true, ...v.tela } : { ok: false, erros: v.erros };
  }
  // parecer: só evento do emissor d3-hml, ator desenvolvedor-3 (P-2); aprovação humana com passkey verificada: ainda não ligada (I3)
  // C4-1 (parecer D3 68cd933): o registro grava da nota só texto/para; o parecer do canal MCANAL/1 vem na 1ª linha do texto,
  // no formato fixo "[D3] PARECER/1 <aprovado|reprovado> <commit 40 hex>". A origem continua sendo o que o BANCO registrou
  // (emissor d3-hml + ator desenvolvedor-3); o texto só carrega o resultado e o commit.
  const par = [...evs].reverse().map((e) => ({ e, p: e.emissor === D3_EMISSOR && e.por === "desenvolvedor-3" && e.tipo === "nota" ? lerParecerD3(e.dados) : null })).find((x) => x.p);
  const parecer = par?.p ? { origem: "registro", emissor: par.e.emissor, por: par.e.por, resultado: par.p.resultado, commit: par.p.commit } : null;
  // C4: aprovação = nota do painel do Renato com o corpo assinado; a passkey é CONFERIDA DE NOVO aqui (nada vale por estar gravado)
  let aprovacao: any = null;
  const ap = [...evs].reverse().find((e) => e.tipo === "nota" && e.por === "renato.couto" && e.dados?.canal === "painel" && typeof e.dados?.texto === "string" && e.dados.texto.startsWith(APROV + " "));
  if (ap && dep.conferirPasskey && ent) {
    let x: any = null; try { x = JSON.parse(ap.dados.texto.slice(APROV.length + 1)); } catch { /* ilegível = sem aprovação */ }
    const c0 = x?.corpo ? (() => { try { return JSON.parse(x.corpo); } catch { return null; } })() : null;
    if (c0 && c0.v === APROV && c0.tarefa === t.tarefa && c0.commit === ent.dados.entrega.commit && c0.ramo === ent.dados.entrega.ramo && x.corpo === corpoAprovacaoSol(c0)
        && (await dep.conferirPasskey(x.corpo, x.passkey)) === null)
      aprovacao = { tipo: "humano", por: "renato.couto", commit: c0.commit, passkey: { verificada_pelo_servidor: true, commit: c0.commit }, seq: ap.seq };
  }
  const pub = podePublicar({ entrega: ent?.dados?.entrega, remoto, parecer, aprovacao });
  return r(200, {
    tarefa: t.tarefa, estado: t.estado, executor: t.executor, revisor: t.revisor,
    eventos: evs.map((e) => ({ seq: e.seq, tipo: e.tipo, por: e.por, emissor: e.emissor, em: e.gravado_em })),
    evidencias, entrega: tela, parecer, aprovacao: aprovacao && { por: aprovacao.por, commit: aprovacao.commit, seq: aprovacao.seq, passkey_conferida: true },
    publicacao: { pode: false, motivo: pub.motivo, faltas: pub.faltas, bloqueada: true, condicoes_cumpridas: pub.condicoes_cumpridas === true },
  });
}

/** POST /pts/v1/painel/sol/{tarefa}/aprovacao — C4: o Renato aprova o COMMIT da entrega com a passkey; o servidor confere tudo de novo
 *  (entrega no GitHub, parecer do D3 do mesmo commit, assinatura WebAuthn sobre tarefa+ramo+commit+hora) e só então registra.
 *  A publicação continua BLOQUEADA nesta fase: aprovar ≠ publicar. */
export async function aprovarSol(dep: Dep, humano: string, tarefa: string, corpoTxt: string): Promise<R> {
  if (humano !== HUMANO_PEDIDO) return r(403, { erro: "só o Renato aprova" }, "humano");
  if (!dep.conferirPasskey || !dep.gravarAprovacao) return r(503, { erro: "conferência de passkey indisponível" }, "sem passkey");
  let c: any; try { c = JSON.parse(corpoTxt); } catch { return r(400, { erro: "JSON inválido" }, "json"); }
  if (!c || typeof c !== "object" || Array.isArray(c)) return r(400, { erro: "o corpo precisa ser um objeto JSON" }, "corpo");
  const extras = Object.keys(c).filter((k) => !["commit", "em", "passkey"].includes(k));
  if (extras.length) return r(422, { erro: "campos não aceitos: " + extras.slice(0, 5).join(", ") }, "campos");
  if (typeof c.commit !== "string" || !/^[0-9a-f]{40}$/.test(c.commit)) return r(422, { erro: "commit de 40 hex obrigatório" }, "commit");
  const em = Date.parse(String(c.em || "")); const agora = dep.agora().getTime();
  if (!Number.isFinite(em) || Math.abs(agora - em) > 10 * 60_000) return r(422, { erro: "hora da assinatura fora da janela de 10 minutos" }, "hora");
  const sit = await situacaoSol(dep, tarefa);
  if (sit.status !== 200) return sit;
  const s: any = sit.corpo;
  if (!s.entrega?.ok) return r(409, { erro: "sem entrega conferida no GitHub", detalhes: s.entrega?.erros || [] }, "entrega");
  if (s.entrega.commit !== c.commit) return r(409, { erro: "o commit assinado não é o da entrega conferida" }, "commit diferente");
  if (!s.parecer || s.parecer.resultado !== "aprovado" || s.parecer.commit !== c.commit) return r(409, { erro: "falta parecer do D3 (d3-hml) aprovando este commit" }, "parecer");
  if (s.aprovacao?.commit === c.commit) return r(200, { tarefa, ja_aprovada: true, publicacao: s.publicacao }, undefined);
  const corpo = corpoAprovacaoSol({ tarefa, ramo: s.entrega.ramo, commit: c.commit, em: String(c.em) });
  const m = await dep.conferirPasskey(corpo, c.passkey);
  if (m) return r(403, { erro: "passkey recusada: " + m }, "passkey: " + m);
  const g = await dep.gravarAprovacao(tarefa, APROV + " " + JSON.stringify({ corpo, passkey: c.passkey }), s.executor);
  if (g.status !== 201) return r(g.status || 502, { erro: g.erro || "registro recusou" }, g.erro || "registro");
  return r(201, { tarefa, aprovada: true, commit: c.commit, publicacao: { pode: false, bloqueada: true, motivo: "publicação SOL bloqueada nesta fase (PUBLICACAO_SOL_LIGADA = false)" } });
}
