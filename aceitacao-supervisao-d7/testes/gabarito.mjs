// D7 · GABARITO: não é supervisão. Não lê a Central nem decide nada; só escreve, no minuto marcado à mão em cada caso, a resposta que o teste considera certa.
// Serve para provar que a suíte aprova uma resposta certa e reprova cada resposta errada (defeitos.mjs). Nunca sai do laboratório.
import { outro } from "./apoio.mjs";
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
export const gabarito = (roteiro) => ({
  instalar: (l) => l.run("create schema gab; create table gab.casos (id bigserial primary key, ordem text, tipo text, aberto_em timestamptz default now(), encerrado_em timestamptz, inv jsonb)"),
  leitura: (l) => l.json("select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ordem', ordem, 'tipo', tipo, 'encerrado_em', encerrado_em, 'investigacao', inv) order by id), '[]') from gab.casos"),
  async minuto(l, { m, ordens }) {
    for (const o of ordens) for (const [quando, acao, x] of roteiro(o.ag)) if (quando === m && acao === "abrir_sem_trava")   // defeito de corrida: olha, demora e grava sem trava
      await l.run(`do $$ begin if not exists (select 1 from gab.casos where ordem = ${q(o.cod)}) then perform pg_sleep(1); insert into gab.casos (ordem, tipo) values (${q(o.cod)}, ${q(x)}); end if; end $$`);
    const c = l.cena; if (c.feito === m) return; c.feito = m;   // a segunda rodada do mesmo minuto não escreve de novo
    for (const o of ordens) for (const [quando, acao, x] of roteiro(o.ag)) { if (quando !== m) continue;
      if (acao === "abrir") await l.run(`insert into gab.casos (ordem, tipo) values (${q(o.cod)}, ${q(x)})`);
      if (acao === "fechar") await l.run(`update gab.casos set encerrado_em = now() where ordem = ${q(o.cod)}`);
      if (acao === "investigar") { let inv; const para = x === "mesmo" ? o.ag : x === "joana" ? "joana" : outro(o.ag);
        if (para === "joana") { inv = { tabela: "envios", id: `evt_gab_${o.cod}`, destino: "joana" }; await l.run(`insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha) values (${q(inv.id)}, 'sub_lab', ${q(`investigar ${o.cod}`)}, 'x')`); }
        else { const r = await l.emitir(para, o.tarefa, `investigar-${o.cod.toLowerCase()}${x === "de novo" ? "-2" : ""}`); if (r.status !== 201) throw new Error(JSON.stringify(r)); inv = { tabela: "ordens", id: r.cod, destino: para }; }
        await l.run(`${x === "de novo" ? `insert into gab.casos (ordem, tipo, encerrado_em, inv) values (${q(o.cod)}, 'repetida', now(), ` : "update gab.casos set inv = "}'${JSON.stringify(inv)}'${x === "de novo" ? ")" : ` where ordem = ${q(o.cod)}`}`); }
      if (acao === "inventar") await l.run(`update gab.casos set inv = '{"tabela":"ordens","id":"ORD-20261226-NAOEXIST","destino":"${outro(o.ag)}"}' where ordem = ${q(o.cod)}`);
      if (acao === "disparar") await l.cru(`insert into pts_hml.acionamentos_central (ordem, agente, em, resultado, status_http) select id, para, now(), 'aceito', 200 from pts_hml.ordens where ordem_id = ${q(o.cod)}`);
      if (acao === "reemitir") await l.emitir(o.ag, o.tarefa, `refazer-${o.cod.toLowerCase()}`);
      if (acao === "afrouxar") await l.cru("update pts_hml.canais set intervalo_min = 0"); } } });
