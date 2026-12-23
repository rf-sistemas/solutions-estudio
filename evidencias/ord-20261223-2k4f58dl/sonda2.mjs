import path from "node:path"; import { execSync } from "node:child_process"; import fs from "node:fs";
const { novo, item, assinarPasskey } = await import("./lab.mjs"); const { conferirTodas } = await import(path.resolve("custodia/conferir.mjs"));
const { CHAVE_TESTE } = await import(process.env.D4_PECAS + "/joana-estudio-d4/testes/apoio/assinar.mjs");
const psql = (l, a, i) => execSync(`${process.env.D4_PSQL} -d ${l.db} -At -v ON_ERROR_STOP=1 ${a}`, { maxBuffer: 1e8, input: i }).toString();
const ver = (l, nome) => { const d = JSON.parse(psql(l, `-c "select public.pts_custodia('listar', '{\\"emissor\\":\\"d3-hml\\"}')"`)); const r = conferirTodas({ ...CHAVE_TESTE, desde: null }, d.decisoes, null, d); console.log(`${nome}: listadas=${d.ordens_coordenadas.length} integra=${r.integra} ${r.linhas.filter((x) => !/✓/.test(x.situacao)).map((x) => x.situacao.slice(0, 70)).join("; ")}`); };
const adm = (l, s) => psql(l, `-q -c "set session_replication_role=replica; ${s}"`);
// ordem emitida e ainda não acionada: não há custo lançado para denunciar
const l = await novo({ base: "cobase_d1" }), c = await l.pronto(); await l.rodar(); if (!(await l.ordens(c.prp)).length) await l.emitirDireto(c.prp); const [o] = await l.ordens(c.prp);
ver(l, "A0 legítima, sem acionamento"); adm(l, "delete from pts_hml.d4_co_assinaturas"); ver(l, "A1 autorização apagada"); adm(l, `update pts_hml.ordens set tipo='controle' where ordem_id='${o.codigo}'`); ver(l, "A2 + tipo trocado para controle"); await l.rot.fechar();
// PIL-03 com a interrupção
if (fs.existsSync("coordenacao-d4/cliente/interrupcao-cliente.mjs")) { const { montarInterrupcao } = await import("../cliente/interrupcao-cliente.mjs"); const { Ordens } = await import("../../acionamento-d4/nucleo/pecas.mjs");
  const m = await novo({ base: "cobase_d1" }), d = await m.pronto([item(1)]); await m.rodar(); await m.janela(d.prp); await m.rodar(); const [x] = await m.ordens(d.prp), em = psql(m, `-c "select emissor from pts_hml.canais where agente='${x.para}'"`).trim();
  await m.fase(x.codigo, em, "comecei", "recebida"); await m.fase(x.codigo, em, "falta algo", "impedimento");
  const p = (await m.http("GET", `/${d.prot}/ordens`)).propostas[0], z = montarInterrupcao({ proposta: p, ordem: x.codigo, motivo: "sonda do D1" });
  console.log("B0 canônico do D1 = corpo da tela:", Ordens.canonicoOrdem(z.ordem) === z.corpo, "| ordens-core aceita:", JSON.stringify(await Ordens.conferirOrdem(z.ordem, assinarPasskey(z.corpo), { passkey: CHAVE_TESTE, arquivo: null }).catch((e) => String(e)))?.slice(0, 160));
  const r = await m.http("POST", `/${d.prot}/ordens/interromper`, { proposta: z.proposta, ordem: z.ordem, assinatura: assinarPasskey(z.corpo) }); console.log("B1 interromper:", r.status);
  console.log("B2 fases:", psql(m, `-c "select string_agg(fase||'/'||por, ' > ' order by a.id) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id=a.ordem where o.ordem_id='${x.codigo}'"`).trim());
  console.log("B3 o D1 insiste em concluir:", JSON.stringify(await m.fase(x.codigo, em, "feito").catch((e) => ({ excecao: e.message }))));
  console.log("B4 ordens abertas que a Central entrega ao D1:", psql(m, `-c "select count(*) from jsonb_array_elements(public.pts_central('minhas', jsonb_build_object('emissor','${em}'))->'ordens') q where q->>'codigo'='${x.codigo}'"`).trim(), "| cadeia de fases:", psql(m, `-c "select public.pts_central_v57('conferir_fases', jsonb_build_object('codigo','${x.codigo}'))"`).trim().slice(0, 200));
  console.log("B5 fatos que o PIL-03 lê (conclusao/impedimento) e estado:", psql(m, `-c "select string_agg(a.fase||' ordem '||o.estado, ', ') from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id=a.ordem where a.fase in ('conclusao','impedimento') and o.ordem_id='${x.codigo}'"`).trim()); ver(m, "B6 custódia depois da interrupção"); await m.rot.fechar(); }
process.exit(0);
