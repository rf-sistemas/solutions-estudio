// apoio: a Joana nativa real (r5 ou r4, com o encaixe) com a delegação. Simulados: modelo, /fire, relógio e a passkey (fictícia)
import { randomBytes, createHash } from "node:crypto"; import { execFileSync } from "node:child_process"; import assert from "node:assert/strict";
export const L = await import(process.env.A183), { A, D1, sql, js, rpcDe, escrever, pedido, resposta, emissor, modelo, CHAMA, OK, atender, criarEncaminhador } = L;
export const J = await import(process.env.FUNCAO + "janelas.mjs"), DL = await import(process.env.CLI), PK = await import(process.env.ASSINAR);
export const D3 = "desenvolvedor-3", D4 = "desenvolvedor-4", D6 = "desenvolvedor-6", AG = { [D1]: { janela: 6, dia: 24, horas: 12 }, [D3]: { janela: 4, dia: 6, horas: 12 } };
const [cmd, ...arg] = process.env.PSQL.split(" ");
export async function banco({ molde = process.env.MD, delegar: d = true, d3 = false, agentes = AG, medido = true, ...o } = {}) {
  const b = await A.novo({ molde, janela: null, ligado: d3 }); b.run("update joana_memoria.config set valor = 'true' where chave = 'encaminhar'"); b.rpc = rpcDe(b); b.jj = (op, p = {}) => b.rpc("joana_janelas", { op, p });
  b.arq = (f) => { try { return execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-f", process.env.SQLJ + "/" + f], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { throw new Error(/ERROR:\s+(.*)/.exec(e.stderr)?.[1] ?? e.stderr); } };
  b.run("update pts_hml.config set valor = valor #- '{desenvolvedor-3,motivo}' || jsonb_build_object('desenvolvedor-3', (valor->'desenvolvedor-3') || '{\"bloqueado\": false}') where chave = 'central_politica'");   // no laboratório o D3 fica liberado
  if (!d3) b.run("update pts_hml.config set valor = valor || '{\"ativo\": false}' where chave = 'd3_direto'");   // sem o canal direto ligado, a identidade do D3 é a medida pela função
  if (medido && molde === process.env.MD) await medida(b, [D1, D3]);
  if (d) { const r = await delegar(b, { agentes, ...o }); assert.equal(r.status, 201, JSON.stringify(r)); } return b; }
/** o que a função mediria e registraria no ciclo (o prontidao.test.mjs usa a medição real) */
export const ITENS = ["rotina", "ponte", "ordens_joana", "conector"], medida = async (b, agentes, x = {}) => { const r = await b.jj("verificar", { itens: agentes.flatMap((agente) => ITENS.map((item) => ({ agente, item, ok: !(item in x), motivo: x[item] ?? "certo" }))) }); assert.equal(r.status, 200, JSON.stringify(r)); return r; };
let n = 0; export const cod = () => A.K.novoIdOrdem();
export function ordem(o = {}, m = {}) { const agora = m.agora ?? Date.now(); return { ...DL.montarOrdem({ agentes: AG, ate: null, ...o }, { agora, ordem_id: cod() }), ...(m.mexer || {}) }; }
export const assinar = (ord, x) => PK.assinarPasskey(DL.canonico(ord), x);
export const delegar = (b, o = {}, m = {}) => { const ord = m.ord ?? ordem(o, m); return DL.rotaDelegacao("POST", "delegar", { ordem: ord, assinatura: m.assinatura ?? assinar(ord, m.chave) }, { humano: "renato.couto", rpc: b.jj }); };
export const painel = (b, op, c = {}) => DL.rotaDelegacao(op === "situacao" ? "GET" : "POST", op, c, { humano: "renato.couto", rpc: b.jj });
export const rodada = (b) => b.jj("rodada");
export const abertas = (b) => js(b, "select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'cod', j.ordem_id, 'ag', j.agentes, 'v', j.versao, 'fim', j.fim) order by j.id), '[]') from pts_hml.janelas j where encerrada_em is null");
export const motivo = (b, cod) => sql(b, `select motivo_fim from pts_hml.janelas where ordem_id = '${cod}'`);
export const eventos = (b, tipo) => Number(sql(b, `select count(*) from pts_hml.jd_eventos where tipo = '${tipo}'`));
/** anda o relógio: tudo o que tem hora vai para trás */
export const passar = (b, min, prazo = false) => {   // prazo: anda também o fim da delegação (só para testar o vencimento)
  const i = `- interval '${min} min'`; b.run(`set session_replication_role = replica; update pts_hml.acionamentos_central set em = em ${i}, concluido_em = concluido_em ${i}; update pts_hml.ordens set criada_em = criada_em ${i}, atualizada_em = atualizada_em ${i}, expira_em = expira_em - case when ord ? 'expira_em' then interval '0' else interval '${min} min' end;
  update pts_hml.janelas set inicio = inicio ${i}, fim = fim ${i}, encerrada_em = encerrada_em ${i}; update pts_hml.jd_janelas set em = em ${i}; update pts_hml.jd_delegacoes set registrada_em = registrada_em ${i}${prazo ? `, ate = ate ${i}` : ""}; update pts_hml.jd_agentes set pausado_em = pausado_em ${i}, retomado_em = retomado_em ${i};
  update joana_memoria.intencoes set em = em ${i}, atualizado_em = atualizado_em ${i}, reserva_ate = reserva_ate ${i}`); };
export const dep = (b, m, x = {}) => { const rpc = x.rpc ?? b.rpc, janelas = "janelas" in x ? x.janelas : J.criarJanelas({ rpc }); return { rpc, modelo: m, segredo: "segredo-de-teste", baixar: async () => null, agora: () => Date.now(), sha256hex: async (t) => createHash("sha256").update(t).digest("hex"), encaminhar: criarEncaminhador({ rpc, emitir: x.emitir ?? emissor(b), janelas }) }; };
/** mensagem do titular atendida pela nativa real; devolve o texto gravado na conversa */
export async function dizer(b, prot, texto, m = modelo(OK), x = {}) { const seq = escrever(b, prot, texto), r = await atender({ protocolo: prot, seq }, dep(b, m, x)); return { r, seq, resposta: resposta(b, prot, seq) }; }
export const usar = (b, ag, qtd, { min = 0, resultado = "aceito", http = 200 } = {}) => b.run(`set session_replication_role = replica; insert into pts_hml.ordens (codigo, ordem_id, ord, assinatura, emissor_ord, origem, humano, selo, para, tipo, classe, texto, estado, expira_em) select 'LAB-' || gen_random_uuid(), 'ORD-20261224-' || upper(substr(md5(random()::text), 1, 8)), '{}', '{}', 'joana', 'joana_mcp', 'joana', 'lab', '${ag}', 'executar', 'hml_baixo_risco', 'x', 'concluida', now() from generate_series(1, ${qtd});
  insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em) select id, '${ag}', '${resultado}', ${http}, now() - interval '${min} min' + (id || ' ms')::interval from pts_hml.ordens where para = '${ag}' order by id desc limit ${qtd}`);
export const terminar = (b, ag) => b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida', atualizada_em = now() where para = '${ag}'`);
export const pendente = (b, ag, { tipo = ag === D3 ? "auditar" : "executar", val = 600 } = {}) => { const c = cod(); b.run(`set session_replication_role = replica; insert into pts_hml.ordens (ordem_id, ord, assinatura, emissor_ord, origem, humano, selo, para, tipo, classe, texto, estado, expira_em) values ('${c}', '{"versao":"ORD/1"}', '{}', 'joana', 'joana_mcp', 'joana', 'lab', '${ag}', '${tipo}', 'hml_baixo_risco', 'x', 'pendente', now() + interval '${val} min')`); return c; };
export const jan = async (b, agente, p = {}) => { const r = await b.jj("abrir", { agente, ...p }); assert.equal(r.status, 201, JSON.stringify(r)); return r; };
/** dados FICTÍCIOS que D1 e Renato cadastrariam para incluir mais um desenvolvedor */
export const incluir = (b, ag) => b.run(`insert into pts_hml.agentes select (jsonb_populate_record(g, jsonb_build_object('id', '${ag}'))).* from pts_hml.agentes g where id = '${D3}' on conflict do nothing; insert into pts_hml.emissores select (jsonb_populate_record(e, jsonb_build_object('id', '${ag}-hml'))).* from pts_hml.emissores e where id = (select emissor from pts_hml.canais where agente = '${D3}'); insert into pts_hml.canais select (jsonb_populate_record(c, jsonb_build_object('agente', '${ag}', 'emissor', '${ag}-hml'))).* from pts_hml.canais c where agente = '${D3}';
  update pts_hml.config set valor = valor || jsonb_build_object('${ag}', valor->'${D1}') where chave = 'central_politica';
  create table if not exists pts_hml.d4_ac_perfis (agente text primary key, ativo boolean); insert into pts_hml.d4_ac_perfis values ('${ag}', true); create or replace function pts_hml.d4_ac_ligado() returns boolean language sql stable as $$ select true $$;
  insert into pts_hml.jd_verificacoes (agente, item, ok, motivo) select '${ag}', i, true, 'certo' from unnest(array['rotina', 'ponte', 'ordens_joana', 'conector']) i`);
