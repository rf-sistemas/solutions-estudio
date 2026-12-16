// MAESTRO/1 · A1 (nota 139, ORD-20261216-NWVPCRKW): ordem assinada BARRADA POR INTERVALO fica PENDENTE e dispara SOZINHA,
// UMA vez, quando o intervalo vence — dentro da janela e sem nova assinatura. Hoje (pts_hml v5.10) a recusa por intervalo vira
// impedimento e exige nova ordem assinada (resíduo C2/J-08: D1 concluiu 01:21:52Z, D3 barrado 01:22:31Z, nenhuma nova tentativa).
//
// Este módulo é a REFERÊNCIA local (pura + registro em arquivo) do que a central faria no servidor. Nada aqui liga canal,
// aplica migração ou chama rede: quem dispara é a função `disparar` injetada (nos testes, um contador).
//
//  barrar(ordem)      : grava a pendência { codigo, para, liberada_em = último acionamento + intervalo } (idempotente por código).
//  decidir(p, ctx)    : PURA. No instante do disparo REVALIDA tudo, com o estado de AGORA (não o da hora em que foi barrada):
//     F1 assinatura/delegação/validade da ordem (conferir() = custodia/ordens-core.mjs › conferirOrdem com as chaves atuais
//        — chave retirada ou vencida depois de barrar ⇒ impedida);
//     F2 ordem não cancelada/revogada nem já acionada por outro caminho (estado da ordem no registro);
//     F3 janela aberta que lista o agente, não encerrada/revogada, e agora < fim;
//     F4 validade restante da ordem ≥ validadeMinMs (não dispara ordem que vence durante a execução);
//     F5 canal autorizado e ativo para o agente;
//     F6 teto da janela (acionamentos desde o início da janela < limite);
//     F7 intervalo: agora ≥ liberada_em E agora ≥ último acionamento + intervalo (outro acionamento no meio empurra a fila).
//     Resultado: "disparar" | "aguardar" (só F7 ainda não venceu) | "impedir" (qualquer outra falha — terminal, com motivo).
//  rodar(ctxDe, disparar): varre as pendências; para cada "disparar" REIVINDICA o disparo de forma atômica (O_EXCL) — só um
//     processo ganha, os outros veem "ja_disparada"; "impedir" também é reivindicado (uma vez) e vira registro terminal.
import fs from "node:fs";
import path from "node:path";
import { instanteMs as ms } from "./maestro-core.mjs";

export const VERSAO_FILA = "FILA-INTERVALO/1";
const RE_COD = /^ORD-\d{8}-[0-9A-Z]{8}$/;

/** PURA: decide o que fazer com a pendência AGORA. ctx: { agora, conferir: ()=>{ok,motivo}, ordemEstado, janela, canal, acionamentosNaJanela, ultimoAcionamento, validadeMinMs } */
export function decidir(p, ctx) {
  const agora = ctx.agora;
  if (!Number.isFinite(agora)) return { acao: "impedir", motivo: "F0: relógio inválido (fail-closed)" };
  const c = ctx.conferido;
  if (!c || c.ok !== true) return { acao: "impedir", motivo: "F1: ordem não confere agora (" + (c?.motivo || "sem conferência") + ")" };
  if (c.ordem?.ordem_id !== p.codigo || c.ordem?.para !== p.para) return { acao: "impedir", motivo: "F1: ordem conferida não é a da pendência" };
  if (ctx.ordemEstado !== "impedida_intervalo" && ctx.ordemEstado !== "pendente") return { acao: "impedir", motivo: "F2: ordem em estado " + ctx.ordemEstado + " (cancelada, revogada ou já acionada)" };
  const j = ctx.janela;
  const fim = ms(j?.fim), ini = ms(j?.inicio);
  if (!j || !Number.isFinite(fim) || !Number.isFinite(ini)) return { acao: "impedir", motivo: "F3: sem janela aberta" };
  if (j.encerrada_em != null || j.revogada_em != null) return { acao: "impedir", motivo: "F3: janela encerrada ou revogada" };
  if (agora >= fim) return { acao: "impedir", motivo: "F3: janela terminou antes do intervalo vencer" };
  if (!Array.isArray(j.agentes) || !j.agentes.includes(p.para)) return { acao: "impedir", motivo: "F3: janela não lista " + p.para };
  const exp = ms(c.ordem.expira_em);
  if (!Number.isFinite(exp) || exp - agora < (ctx.validadeMinMs ?? 25 * 60_000)) return { acao: "impedir", motivo: "F4: validade restante da ordem abaixo do mínimo" };
  const k = ctx.canal;
  if (!k || k.agente !== p.para || k.ativo !== true || k.autorizado !== true) return { acao: "impedir", motivo: "F5: canal do agente desligado ou não autorizado" };
  if (!Number.isInteger(k.limite) || !Number.isInteger(ctx.acionamentosNaJanela) || ctx.acionamentosNaJanela >= k.limite) return { acao: "impedir", motivo: "F6: teto da janela atingido" };
  const lib = ms(p.liberada_em);
  if (!Number.isFinite(lib)) return { acao: "impedir", motivo: "F7: liberada_em inválido" };
  const ult = ctx.ultimoAcionamento == null ? -Infinity : ms(ctx.ultimoAcionamento);
  if (Number.isNaN(ult) || !Number.isInteger(k.intervalo_min) || k.intervalo_min < 0) return { acao: "impedir", motivo: "F7: último acionamento ou intervalo inválido" };
  const pronto = Math.max(lib, ult + k.intervalo_min * 60_000);
  if (agora < pronto) return { acao: "aguardar", ate: new Date(pronto).toISOString() };
  return { acao: "disparar" };
}

/** Fila em pasta local (referência do que seria a tabela pts_hml.fila_intervalo). */
export function abrirFila(pasta) {
  fs.mkdirSync(path.join(pasta, "pendentes"), { recursive: true });
  fs.mkdirSync(path.join(pasta, "feitas"), { recursive: true });
  const pend = (cod) => { if (!RE_COD.test(cod)) throw new Error("código de ordem inválido"); return path.join(pasta, "pendentes", cod + ".json"); };
  const feita = (cod) => path.join(pasta, "feitas", cod + ".json");
  /** O_EXCL: true só para o primeiro (um disparo/impedimento por ordem, mesmo com N vigias em paralelo ou em processos diferentes) */
  const reivindicar = (cod, dados) => {
    try { const fd = fs.openSync(feita(cod), "wx", 0o600); fs.writeSync(fd, JSON.stringify(dados)); fs.fsyncSync(fd); fs.closeSync(fd); return true; }
    catch (e) { if (e.code === "EEXIST") return false; throw e; }
  };
  return {
    /** barra por intervalo: grava a pendência (idempotente). */
    barrar({ codigo, para, ultimo_acionamento, intervalo_min, barrada_em }) {
      const u = ms(ultimo_acionamento);
      if (!Number.isFinite(u) || !Number.isInteger(intervalo_min) || intervalo_min < 1) throw new Error("barrar: último acionamento ou intervalo inválido");
      const p = { versao: VERSAO_FILA, codigo, para, barrada_em, liberada_em: new Date(u + intervalo_min * 60_000).toISOString().replace(".000Z", "Z") };
      try { const fd = fs.openSync(pend(codigo), "wx", 0o600); fs.writeSync(fd, JSON.stringify(p)); fs.closeSync(fd); return { situacao: "nova", pendencia: p }; }
      catch (e) { if (e.code === "EEXIST") return { situacao: "ja_pendente", pendencia: JSON.parse(fs.readFileSync(pend(codigo), "utf8")) }; throw e; }
    },
    pendentes() {
      return fs.readdirSync(path.join(pasta, "pendentes")).filter((n) => n.endsWith(".json")).sort()
        .map((n) => JSON.parse(fs.readFileSync(path.join(pasta, "pendentes", n), "utf8")))
        .filter((p) => !fs.existsSync(feita(p.codigo)));
    },
    resultado: (cod) => (fs.existsSync(feita(cod)) ? JSON.parse(fs.readFileSync(feita(cod), "utf8")) : null),
    /**
     * Uma varredura. ctxDe(p) devolve o contexto ATUAL (relê ordem, chaves, janela, canal e contagens). disparar(p) é o
     * acionamento real (fora deste módulo). Devolve [{ codigo, acao, situacao }].
     */
    async rodar(ctxDe, disparar) {
      const out = [];
      for (const p of this.pendentes()) {
        const d = decidir(p, await ctxDe(p));
        if (d.acao === "aguardar") { out.push({ codigo: p.codigo, acao: "aguardar", ate: d.ate }); continue; }
        if (!reivindicar(p.codigo, { codigo: p.codigo, acao: d.acao, motivo: d.motivo ?? null, em: new Date().toISOString() })) { out.push({ codigo: p.codigo, acao: d.acao, situacao: "ja_disparada" }); continue; }
        if (d.acao === "disparar") {
          // no máximo uma vez: falha no acionamento NÃO volta para a fila (vira registro terminal para a Joana/Renato)
          try { await disparar(p); }
          catch (e) { fs.writeFileSync(feita(p.codigo), JSON.stringify({ codigo: p.codigo, acao: "falha_disparo", motivo: String(e?.message || e).slice(0, 300), em: new Date().toISOString() })); out.push({ codigo: p.codigo, acao: "falha_disparo", situacao: "feita" }); continue; }
        }
        out.push({ codigo: p.codigo, acao: d.acao, situacao: "feita", motivo: d.motivo ?? null });
      }
      return out;
    },
  };
}
