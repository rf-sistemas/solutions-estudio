// D4 · Demanda nº 20 — apoio dos testes: fala com o Postgres DESCARTÁVEL (D4_PSQL), nunca com o banco real.
// As ações da Joana e do Maestro usam as MESMAS operações que o MCP 51e61a1 usa (comentar_demanda = insert em demanda_eventos;
// pts_criar_tarefa = pts_hml_joana('criar'); ordem_emitir = pts_central('emitir') depois de conferida a assinatura; fases = pts_central('fase')).
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { assinarPasskey } from "./assinar.mjs";
export { assinarPasskey, outraChave, CHAVE_TESTE, pAcesso, pCiencia, corpoAcesso, corpoCiencia } from "./assinar.mjs";
export const PSQL = process.env.D4_PSQL;
if (!PSQL) throw new Error("rode pelo testes/rodar.sh (D4_PSQL ausente)");
// v5.1 · CV-2: o login FICTÍCIO da Joana no MCP (mcp_acessos.papel = 'joana', criado por acessos-ficticios.mjs) e o login fictício do D1
// chamado "Joana (fictícia)" que tem papel 'renato' (fixture 05_fixtures.sql do D1) — esse NÃO fala como a Joana.
export const JOANA_MCP = "00000000-0000-4000-a000-00000000d0a1", OUTRO_LOGIN_MCP = "00000000-0000-4000-a000-00000000d004";
const OPS_DA_JOANA = new Set(["responder", "vincular", "guarda_maestro"]);
export const ANA = "00000000-0000-4000-a000-00000000a001", BRUNO = "00000000-0000-4000-a000-00000000b002", CARLA = "00000000-0000-4000-a000-00000000c003";
const q = (s) => s.replace(/\$j\$/g, "$ j$");
export const DB = process.env.D4_DB || "d4";   // rodar.sh roda as suítes de banco em d4 (base 51e61a1) e em d4v16 (v16 e68da73)
export function banco(db = DB) {
  const run = (sql, fx = true) => execSync(`${PSQL} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: (fx ? "set pts_hml.fixture_local = on;\n" : "") + sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  const js = (sql, fx) => JSON.parse(run(sql, fx).split("\n").pop());
  const tenta = (sql) => { try { return { ok: true, v: run(sql, false) }; } catch (e) { return { ok: false, erro: String(e.stderr || e.message) }; } };
  const rpcCru = (op, p = {}) => js(`select public.estudio_joana('${op}', $j$${q(JSON.stringify(p))}$j$::jsonb)`);
  // chamadas diretas de teste às operações da Joana levam o login dela (como o MCP manda); para testar outro login, passe login_mcp
  const rpc = (op, p = {}) => rpcCru(op, OPS_DA_JOANA.has(op) && !("login_mcp" in p) ? { login_mcp: JOANA_MCP, ...p } : p);
  const rpcAsync = async (op, p) => rpcCru(op, p);   // rota e MCP: SEM injeção (o MCP tem de mandar o login sozinho — loginMcp)
  // ---- o que a Joana faz hoje pelo MCP 51e61a1 ----
  // comentar_demanda do MCP do D1: grava por = 'joana' (para qualquer login) e o próprio servidor MCP registra em mcp_log quem chamou
  const comentarDemanda = (demanda, texto, login = JOANA_MCP) => run(`insert into public.demanda_eventos (demanda, por, texto) values (${Number(demanda)}, 'joana', $j$${q(texto)}$j$);
    insert into public.mcp_log (user_id, client_id, ferramenta, args, ok, ms) values ('${login}', 'chatgpt-ficticio', 'comentar_demanda', jsonb_build_object('id', ${Number(demanda)}, 'texto', $j$${q(texto)}$j$), true, 5);`);
  // pts_criar_tarefa como a Joana faz hoje; com `protocolo`, ele vai na descrição (A-1: só assim a tarefa se liga ao pedido sozinha)
  const criarTarefa = (demanda, { protocolo, executor = "dev1-claude", revisor = "revisor-auto", projeto = "teste", descricao } = {}) =>
    js(`select public.pts_hml_joana('criar', $j$${q(JSON.stringify({ titulo: "Pedido do Estúdio (fictício)", executor, revisor, projeto, demanda,
      ...(descricao || protocolo ? { descricao: descricao ?? `Pedido do Solutions Estúdio ${protocolo}.` } : {}) }))}$j$::jsonb)`);
  // autorização do Motor como o servidor montaria depois de conferir a passkey do Renato (a passkey em si é SIMULADA no laboratório)
  const corpoMotor = (protocolo, projeto, texto, usos = 1, horas = 1, em = new Date().toISOString()) =>
    ({ em, corpo: `ESTUDIO-MOTOR-AUTORIZA/2 ${protocolo} ${projeto} ${createHash("sha256").update(String(texto).trim()).digest("hex")} ${usos} ${horas} ${em}` });
  // M-4 (3ª missão): a autorização leva a ASSINATURA WebAuthn sobre o corpo. No laboratório quem assina é a passkey FICTÍCIA de teste
  // (CHAVE_TESTE, par P-256 gerado aqui); a guarda do Motor é chamada com essa chave no lugar da chave fixada do Renato.
  const autorizarMotor = (protocolo, projeto, texto, { usos = 1, horas = 1, humano = "renato.couto", em, assinar = assinarPasskey } = {}) => {
    const c = corpoMotor(protocolo, projeto, texto, usos, horas, em);
    return rpc("autorizar_motor", { protocolo, humano, texto, usos, horas, em: c.em, corpo: c.corpo, assinatura: assinar(c.corpo) });
  };
  const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const novaOrdem = () => "ORD-20261220-" + Array.from({ length: 8 }, () => A[Math.floor(Math.random() * 32)]).join("");
  // [finalidade: …] no início do texto (convenção da v16 e68da73: a trava d4_ordem_unica usa agente + tarefa + finalidade)
  const emitir = (tarefa, para = "dev1-claude", tipo = "executar", texto0 = "executar o pedido do Estúdio (fictício)") => {
    const oid = novaOrdem();
    const texto = /^\s*\[finalidade:/i.test(texto0) ? texto0 : `[finalidade: f${createHash("sha256").update(texto0).digest("hex").slice(0, 8)}] ${texto0}`;
    const r = js(`select public.pts_central('emitir', jsonb_build_object('conferida', true, 'origem', 'joana_mcp', 'humano', 'joana', 'assinatura', '{}'::jsonb,
      'ord', jsonb_build_object('versao','ORD/1','ordem_id','${oid}','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${para}','tipo','${tipo}',
      'tarefa','${tarefa}','texto',$j$${q(texto)}$j$,'emitida_em',now(),'expira_em',now() + interval '6 hours')))`);
    if (r.status !== 201) throw new Error("emitir recusado: " + JSON.stringify(r));
    return { ...r, codigo: oid };
  };
  const fase = (codigo, f, det = "", emissor = "dev1-claude") =>
    js(`select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor','${emissor}','fase','${f}','detalhe',$j$${q(det)}$j$,'sessao','s-ficticia'))`);
  const parecerD3 = (tarefa, resultado, commit) =>
    js(`select pts_hml.registrar_evento('d3-hml', '${tarefa}', (select seq + 1 from pts_hml.tarefas where id = '${tarefa}'), 'desenvolvedor-3', now(),
      jsonb_build_object('tipo','nota','texto',$j$[D3] PARECER/1 ${resultado} ${commit}\nparecer fictício$j$), null)`);
  // a guarda do Motor no laboratório: o banco é este, a chave é a de teste
  const bancoMotor = { autorizacoes: async (p) => rpc("pode_motor", p), consumir: async (p) => rpc("consumir_motor", p),
    vincular: async (p) => rpc("vincular_motor", p), continuar: async (p) => rpc("continuar_motor", p) };   // v4 (N-1)
  return { run, js, tenta, rpc, rpcCru, rpcAsync, comentarDemanda, criarTarefa, corpoMotor, autorizarMotor, emitir, fase, parecerD3, bancoMotor };
}
// M-1 (VINCULO/1.1, R-V1): a linha formal de entrega na conclusão da ordem EXECUTAR
export const linhaEntrega = (commit, ramo = "entrega/ord-ficticia") => `ENTREGA: repo=rf-sistemas/solutions-tests ramo=${ramo} commit=${commit}`;
export const linhaParecer = (veredito, ordem, commit) =>
  `PARECER: ${veredito} ordem=${ordem} commit=${commit} parecer=rf-sistemas/solutions-tests@${"b".repeat(40)}/parecer-ficticio.md sha256=${"c".repeat(64)}`;
export const hex = (n) => [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join("");
export const pid = () => "ped-" + hex(24);
