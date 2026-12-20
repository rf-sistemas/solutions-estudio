#!/usr/bin/env node
// Prova de que os testes pegam defeito: cada mutação estraga uma regra numa CÓPIA temporária e a suíte tem de falhar.
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const M = [
  ["orcamento: ignora reservas ativas", "nucleo/orcamento.mjs", "s.gasto_micro + s.reservado_micro + valorMicro > s.limite_micro", "s.gasto_micro + valorMicro > s.limite_micro"],
  ["orcamento: trava não bloqueia", "nucleo/orcamento.mjs", "if (s.travada) {", "if (false) {"],
  ["orcamento: alerta repetido", "nucleo/orcamento.mjs", 'if (a.tipo !== "bloqueio" && this.emitidos.has(k)) return;', ""],
  ["orcamento: liberar não devolve", "nucleo/orcamento.mjs", 'r.situacao = "liberada";', ""],
  ["autorizacao: aceita sem assinatura", "nucleo/autorizacao.mjs", "if (!this.verificar(canonico(aut), assinatura))", "if (false)"],
  ["autorizacao: aceita curinga", "nucleo/autorizacao.mjs", '|| x.includes("*")', ""],
  ["autorizacao: ignora projeto", "nucleo/autorizacao.mjs", "if (!aut.projetos.includes(projeto)) continue;", ""],
  ["autorizacao: revogação ignorada", "nucleo/autorizacao.mjs", "if (revogada) {", "if (false) {"],
  ["autorizacao: sem limite de 30 dias", "nucleo/autorizacao.mjs", "else if (fim - ini > VALIDADE_MAX_DIAS * 864e5)", "else if (false)"],
  ["seletor: sensível sai para API", "nucleo/seletor.mjs", "if (tarefa.sensivel && m.rota !== \"local\")", "if (false)"],
  ["seletor: IAP sem homologação", "nucleo/seletor.mjs", "if (!h.ok) {", "if (false) {"],
  ["seletor: escolhe a paga mais cara", "nucleo/seletor.mjs", "a.custo_max_usd_micro - b.custo_max_usd_micro ||", "b.custo_max_usd_micro - a.custo_max_usd_micro ||"],
  ["controlador: incerto vira custo real", "nucleo/controlador.mjs", 'if (real.situacao === "incerta") {', "if (false) {"],
  ["economia: comprovada sem aprovação humana", "nucleo/economia.mjs", "if (!(l.aprovada_por_humano && l.ancora_aprovacao))", "if (false)"],
  ["economia: falha não conta contra", "nucleo/economia.mjs", "r.estimada_micro = r.evitado_estimado_micro - r.local_estimado_micro - r.falhas_locais_micro;", "r.estimada_micro = r.evitado_estimado_micro - r.local_estimado_micro;"],
  ["livro: sem hash encadeado", "nucleo/livro.mjs", "if (l.hash_ant !== ant || l.hash !== h)", "if (false)"],
  ["dinheiro: câmbio arredonda para baixo", "nucleo/dinheiro.mjs", "return Math.ceil(usdMicro * c);", "return Math.floor(usdMicro * c);"],
  ["painel: soma por dimensão não conferida", "nucleo/painel.mjs", 'if (p?.totais && p.totais.total_brl_micro !== p.totais.brl_micro + p.totais.energia_brl_micro + p.totais.infra_brl_micro) e.push("totais: total ≠ api + energia + infra");', ""],
];
let mortas = 0;
for (const [nome, arq, de, para] of M) {
  const tmp = mkdtempSync(join(tmpdir(), "mut-"));
  cpSync(raiz, tmp, { recursive: true, filter: (s) => !s.includes("/sql/") && !s.includes("resultados") });
  const f = join(tmp, arq), t = readFileSync(f, "utf8");
  if (!t.includes(de)) { console.log(`?? ${nome}: trecho não encontrado`); rmSync(tmp, { recursive: true }); continue; }
  writeFileSync(f, t.replace(de, para));
  const r = spawnSync(process.execPath, ["--test", ...["nucleo.test.mjs", "simulacao.test.mjs"].map((x) => join(tmp, "testes", x))], { encoding: "utf8" });
  const morta = r.status !== 0; mortas += morta;
  console.log(`${morta ? "MORTA " : "VIVA  "} ${nome}`);
  rmSync(tmp, { recursive: true });
}
console.log(`\n${mortas}/${M.length} mutações detectadas`);
process.exit(mortas === M.length ? 0 : 1);
