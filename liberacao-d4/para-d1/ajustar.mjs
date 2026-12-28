// Ajuste pronto para o D1 sobre a C1–C3 6064457: passa o módulo ao d4_pode e lê executor e auditor da liberação. uso: node ajustar.mjs <pasta joana-coordenadora-20261228>
// Troca só trechos exatos; se algum não casar uma vez, PARA sem gravar nada. Sem a PORTAS/2 instalada ou sem liberação, o comportamento é o de hoje.
import fs from "node:fs";
const pasta = process.argv[2], T = {
  "sql/c1_c3_caminho.sql": [
    ["_missao_caminho(p_conversa text, p_projeto text, p_executor text, p_repo text default null)", "_missao_caminho(p_conversa text, p_projeto text, p_executor text, p_repo text default null, p_modulo text default null)"],
    ["'projeto_conversa', p_conversa));", "'projeto_conversa', p_conversa, 'modulo', p_modulo));   -- PORTAS/2"],
    ["ok := provado or p_executor in ('dev1-claude', 'desenvolvedor-2') or coalesce((d4 #>> '{executor,aberta}')::boolean, false);", "ok := provado or coalesce((d4 #>> '{executor,aberta}')::boolean, p_executor in ('dev1-claude', 'desenvolvedor-2'));"],
    ["and not pts_hml.e_auditor(p_executor);", "and not pts_hml.e_auditor(p_executor);\n  if not ok and to_regprocedure('pts_hml.d4_r09_recusa(text,text)') is not null then ok := not pts_hml.d4_r09_recusa(p_executor, p_projeto); end if;   -- PORTAS/2: executor nomeado pela liberação"],
    ["atr->>'executor', ctx->>'repo');", "atr->>'executor', ctx->>'repo', ctx->>'modulo');"],
    ["joana_memoria._missao_caminho(text, text, text, text), joana", "joana_memoria._missao_caminho(text, text, text, text, text), joana"]],
  "sql/c1_c3_encaixe_missao.sql": [
    ["atr->>'executor', ctx->>'repo');", "atr->>'executor', ctx->>'repo', coalesce(nullif(btrim(e->>'modulo'), ''), ctx->>'modulo'));"],
    ["ag, m.contexto->>'repo');", "ag, m.contexto->>'repo', e.modulo);"]],
  "sql/c2_c3_coordenacao.sql": [
    ["n text := joana_memoria._missao_norm(p_texto);\nbegin", "n text := joana_memoria._missao_norm(p_texto); lib jsonb;\nbegin\n  -- PORTAS/2 (L-2, L-5): em sistema liberado, quem executa e quem audita vêm da liberação do Renato; a competência vale onde não há liberação\n  if to_regprocedure('pts_hml.d4_liberacao(text,text)') is not null then lib := pts_hml.d4_liberacao(p_projeto, p_modulo); end if;"],
    ["if not (ex.executa @> array[alvo] or ex.executa @> array[p_projeto]) then return", "if not (case when lib is null then ex.executa @> array[alvo] or ex.executa @> array[p_projeto] else lib->'executores' ? ex.agente end) then return"],
    ["where c.ativo and (c.executa @> array[alvo] or c.executa @> array[p_projeto])\n", "where c.ativo and case when lib is null then c.executa @> array[alvo] or c.executa @> array[p_projeto] else lib->'executores' ? c.agente end\n"],
    ["and c.agente <> ex.agente and (c.audita @> array[alvo] or c.audita @> array[p_projeto])", "and c.agente <> ex.agente and case when lib is null then c.audita @> array[alvo] or c.audita @> array[p_projeto] else c.agente = lib->>'auditor' end"]] };
const novo = Object.entries(T).map(([f, l]) => { let s = fs.readFileSync(`${pasta}/${f}`, "utf8"); for (const [a, b] of l) { const k = s.split(a).length - 1; if (k !== 1) throw new Error(`PARAR: em ${f} o trecho casou ${k} vez(es): ${a.slice(0, 60)}`); s = s.replace(a, () => b); } return [f, s]; });
for (const [f, s] of novo) { fs.writeFileSync(`${pasta}/${f}`, s); console.log("ajustado", f); }
