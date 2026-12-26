// r9.1 (D1, 26/12/2026, TSK-20261225-WR6XAD): o encaminhamento lê a identidade da Joana de 'encaminhar_login'; 'login_mcp' fica vazio e a resposta da nativa segue pela trava (C-9)
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
import { PEDIDO, TITULAR, UM, sql, banco, pedido, conversar, modelo, conta } from "./apoio183.mjs";
const eq = assert.deepEqual, [cmd, ...arg] = process.env.PSQL.split(" "), JOANA = "00000000-0000-4000-a000-00000000d0a1", R9 = "c14066111d0e32b1a8c9f1a751aaabc8", R91 = "302a464d7fb34bbbbe7edfff45a27ed8";
const arquivo = (b, f) => execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", process.env.X + "/" + f], { stdio: "pipe", encoding: "utf8" });
const falha = (b, f) => { try { arquivo(b, f); return null; } catch (e) { return /PARAR: [^\n]*/.exec(String(e.stderr || e.message))?.[0] ?? String(e.message).slice(0, 200); } };
const cfg = (b, k) => sql(b, `select coalesce(valor #>> '{}', '') from joana_memoria.config where chave = '${k}'`), porta = (b) => sql(b, "select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)')");
const por = (b, p) => sql(b, `select string_agg(por, ',' order by seq) from estudio_joana.eventos where protocolo = '${p}' and tipo = 'resposta_joana'`);
const n3 = (b, p) => { const c = conta(b, p); return [c.tsk, c.ord, c.fire]; };

test("VL-01 separação: login_mcp vazio e encaminhar_login com a identidade da Joana → o comando encaminha 1/1/1 e a resposta continua da trava da integral (rotina:joana-integral)", async () => {
  const b = await banco(), p = pedido(b); eq([cfg(b, "login_mcp"), cfg(b, "encaminhar_login")], ["", JOANA]); await conversar(b, p, PEDIDO); eq(conta(b, p), UM); assert.equal(por(b, p), "rotina:joana-integral");
});
test("VL-02 login_mcp NÃO libera o encaminhamento: encaminhar_login vazio → 409 login_joana e 0/0/0, com login_mcp vazio ou preenchido (e preenchido a resposta muda de caminho: o motivo da r9.1)", async () => {
  for (const lm of ["'null'", `'"${JOANA}"'`]) { const b = await banco(), p = pedido(b); sql(b, `update joana_memoria.config set valor = 'null' where chave = 'encaminhar_login'; update joana_memoria.config set valor = ${lm} where chave = 'login_mcp'`);
    const x = await conversar(b, p, PEDIDO); eq(n3(b, p), [0, 0, 0], lm); assert.match(x.resposta, /NÃO encaminhado|não confirmado/i, lm); assert.match(x.resposta + sql(b, "select coalesce(string_agg(detalhe::text, ' '), '') from joana_memoria.intencao_passos"), /encaminhar_login|login/, lm);
    assert.equal(por(b, p), lm === "'null'" ? "rotina:joana-integral" : "joana", "login_mcp preenchido tira a resposta da trava (C-9)"); }
});
test("VL-03 encaminhar_login só vale para identidade ativa de papel joana: o titular, um id inexistente ou a Joana desativada → 409 e 0/0/0 (nenhuma permissão nova)", async () => {
  for (const [u, ativo] of [[TITULAR, true], ["00000000-0000-4000-a000-0000000000ff", true], [JOANA, false]]) { const b = await banco(), p = pedido(b); sql(b, `update joana_memoria.config set valor = '"${u}"' where chave = 'encaminhar_login'`); if (!ativo) sql(b, "update public.mcp_acessos set ativo = false where papel = 'joana'");
    await conversar(b, p, PEDIDO); eq(n3(b, p), [0, 0, 0], u + " " + ativo); }
});
test("VL-04 delta sobre banco com a r9 (como o HML): a volta devolve a porta da r9 e tira a chave; a ida instala a r9.1 com a chave vazia; repetir não muda; porta diferente ou encaminhar ligado → PARA", async () => {
  const b = await banco({ ligado: false }); eq(porta(b), R91);
  arquivo(b, "joana_integral_v1_8_3_r9_1_volta.sql"); eq([porta(b), sql(b, "select count(*) from joana_memoria.config where chave = 'encaminhar_login'")], [R9, "0"]);
  const acl = sql(b, "select proacl::text from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)')");
  arquivo(b, "joana_integral_v1_8_3_r9_1.sql"); eq([porta(b), cfg(b, "encaminhar_login"), cfg(b, "login_mcp")], [R91, "", ""]); arquivo(b, "joana_integral_v1_8_3_r9_1.sql"); eq(porta(b), R91);
  eq(sql(b, "select proacl::text from pg_proc where oid = to_regprocedure('public.joana_encaminhar(text,jsonb)')"), acl); assert.ok(!/authenticated|anon/.test(acl), acl);
  sql(b, "update joana_memoria.config set valor = 'true' where chave = 'encaminhar'"); assert.match(falha(b, "joana_integral_v1_8_3_r9_1.sql"), /encaminhar não está desligado/); assert.match(falha(b, "joana_integral_v1_8_3_r9_1_volta.sql"), /desligue encaminhar/);
  sql(b, "update joana_memoria.config set valor = 'false' where chave = 'encaminhar'; create or replace function public.joana_encaminhar(op text, p jsonb default '{}') returns jsonb language sql as $$ select '{}'::jsonb $$");
  assert.match(falha(b, "joana_integral_v1_8_3_r9_1.sql"), /não é a da r9 auditada/);
});
test("VL-05 vínculo: preenche encaminhar_login com a ÚNICA identidade ativa de papel joana, sem tocar login_mcp; repetido PARA; volta esvazia; sem r9.1, sem identidade ou com duas → PARA", async () => {
  const b = await banco(), p = pedido(b); sql(b, "update joana_memoria.config set valor = 'null' where chave = 'encaminhar_login'");
  arquivo(b, "vinculo-encaminhar-login.sql"); eq([cfg(b, "encaminhar_login"), cfg(b, "login_mcp")], [JOANA, ""]); assert.match(falha(b, "vinculo-encaminhar-login.sql"), /já preenchido/);
  await conversar(b, p, PEDIDO); eq(conta(b, p), UM); assert.equal(por(b, p), "rotina:joana-integral");
  arquivo(b, "vinculo-encaminhar-login-volta.sql"); eq(cfg(b, "encaminhar_login"), "");
  const c = await banco(); sql(c, "update joana_memoria.config set valor = 'null' where chave = 'encaminhar_login'; update public.mcp_acessos set ativo = false where papel = 'joana'"); assert.match(falha(c, "vinculo-encaminhar-login.sql"), /0 identidades ativas/);
  const d = await banco({ ligado: false }); arquivo(d, "joana_integral_v1_8_3_r9_1_volta.sql"); assert.match(falha(d, "vinculo-encaminhar-login.sql"), /falta a r9.1/);
});
