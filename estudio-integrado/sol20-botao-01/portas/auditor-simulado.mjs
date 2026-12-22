// D8 · SOL20-BOTAO-01 · etapa 5 — AUDITOR SIMULADO (independente: nunca é o autor; o Maestro garante). Confere a entrega CONTRA A
// ESPECIFICAÇÃO, por evidência e não por confiança:
//   A-1 o commit auditado é a ponta do ramo entregue (git do laboratório)
//   A-2 só estilo.css mudou; dentro dele, só a regra do botão-alvo e só as propriedades pedidas (diff das regras CSS)
//   A-3 no navegador, o botão tem a cor e a altura pedidas (estilo computado) e cada uma MUDOU de fato em relação à base
//   A-4 nenhum outro elemento mudou: mesmo estilo computado e MESMA imagem, elemento por elemento (a posição pode descer pela altura nova)
//   A-5 legibilidade: contraste do texto do botão ≥ 4,5:1 (WCAG AA) — informativo, reprova se ficar abaixo
// Grava o parecer no repositório laboratorio/pareceres e devolve a conclusão com o cabeçalho PARECER vinculado (V-3 do D4, lido pelo D1).
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { git, extrair } from "./git-lab.mjs";
import { acharRegra } from "./dev-simulado.mjs";
import { contraste } from "./navegador.mjs";
const regras = (css) => Object.fromEntries([...css.matchAll(/(^|\n)([^{}\n][^{}]*?)\s*\{([^}]*)\}/g)].map((m) => [m[2].trim(), Object.fromEntries(m[3].split(";").map((d) => d.split(":").map((x) => x.trim())).filter((d) => d[0]).map(([k, ...v]) => [k, v.join(":")]))]));
export function criarAuditorSimulado(lab, nav, { agentes = {} } = {}) {
  const cont = {};
  return {
    origem: "simulado", componente: "auditor-simulado (D8, git + Chromium local)",
    async auditar({ agente, ordem, entrega, base, especificacao, pontas }) {
      const f = agentes[agente]?.falhas || {}; cont[agente] = (cont[agente] || 0) + 1;
      if (f.cair && cont[agente] <= f.cair) throw Object.assign(new Error(`${agente} caiu durante a auditoria (falha simulada)`), { transitoria: true });
      const achados = [], ok = (id, v, txt) => achados.push({ id, ok: !!v, txt });
      ok("A-1", pontas?.[entrega.repo]?.[entrega.ramo] === entrega.commit, `commit ${entrega.commit.slice(0, 7)} é a ponta de ${entrega.ramo}`);
      const t = mkdtempSync(join(lab.dir, "aud-")), dA = extrair(lab, entrega.repo, base, join(t, "antes")), dD = extrair(lab, entrega.repo, entrega.commit, join(t, "depois"));
      const mudou = git(lab.dir, ["--git-dir", lab.bare(entrega.repo), "diff", "--name-only", base, entrega.commit]).split("\n").filter(Boolean);
      const cssA = readFileSync(join(dA, "estilo.css"), "utf8"), cssD = readFileSync(join(dD, "estilo.css"), "utf8"), html = readFileSync(join(dD, "index.html"), "utf8");
      const alvo = acharRegra(html, cssD, especificacao.alvo.texto), sel = "." + alvo.classe, rA = regras(cssA), rD = regras(cssD), pedidas = new Set(especificacao.mudancas.map((m) => m.propriedade));
      const fora = Object.keys({ ...rA, ...rD }).filter((s) => s !== sel && JSON.stringify(rA[s]) !== JSON.stringify(rD[s]));
      const noAlvo = Object.keys({ ...rA[sel], ...rD[sel] }).filter((k) => rA[sel]?.[k] !== rD[sel]?.[k]);
      ok("A-2", mudou.length === 1 && mudou[0] === "estilo.css" && !fora.length && noAlvo.every((k) => pedidas.has(k)),
        `arquivos: ${mudou.join(", ") || "nenhum"}; regras fora do alvo alteradas: ${fora.join(", ") || "nenhuma"}; propriedades alteradas em ${sel}: ${noAlvo.join(", ") || "nenhuma"}`);
      const [mA, mD] = [await nav.medir(dA), await nav.medir(dD)], bt = "#" + alvo.id;
      for (const m of especificacao.mudancas) {
        ok("A-3", mD.estilos[bt][m.propriedade] === m.esperado_computado, `${bt} ${m.propriedade}: ${mD.estilos[bt][m.propriedade]} (pedido ${m.esperado_computado})`);
        ok("A-3", mA.estilos[bt][m.propriedade] !== mD.estilos[bt][m.propriedade], `${bt} ${m.propriedade} mudou de fato (${mA.estilos[bt][m.propriedade]} → ${mD.estilos[bt][m.propriedade]})`);
      }
      for (const s of Object.keys(mA.estilos).filter((s) => s !== bt)) {
        const { caixa: cA, ...eA } = mA.estilos[s], { caixa: cD, ...eD } = mD.estilos[s];
        const iguais = JSON.stringify(eA) === JSON.stringify(eD) && cA.w === cD.w && cA.h === cD.h && Buffer.compare(mA.recortes[s], mD.recortes[s]) === 0;
        ok("A-4", iguais, `${s}: ${iguais ? "igual (estilo e imagem)" : "MUDOU: " + Object.keys(eA).filter((k) => eA[k] !== eD[k]).map((k) => `${k} ${eA[k]} → ${eD[k]}`).join("; ") || "imagem diferente"}`);
      }
      const ctr = contraste(mD.estilos[bt].color, mD.estilos[bt]["background-color"]);
      ok("A-5", ctr >= 4.5, `contraste do texto do botão ${ctr}:1 (mínimo 4,5:1)`);
      const veredito = achados.every((a) => a.ok) ? "APROVADO" : "CORRIGIR";
      // parecer no repositório de pareceres (o cabeçalho cita o arquivo e o sha256 dele)
      // CA-7: pasta de trabalho NOVA a cada tentativa (um processo morto no meio de um git deixa index.lock só na pasta dele)
      mkdirSync(join(lab.dir, "trabalho"), { recursive: true }); const w = mkdtempSync(join(lab.dir, "trabalho", `pareceres-${agente}-${ordem.codigo}-`)); git(w, ["clone", "-q", lab.bare("laboratorio/pareceres"), "."]);
      try {
      const caminho = `pareceres/${ordem.codigo}.md`, texto = [`# Parecer ${veredito} — ${ordem.codigo} (laboratório, SIMULADO)`, "", `Entrega auditada: ${entrega.repo} ${entrega.ramo} ${entrega.commit}`, `Base: ${base}`, `Especificação: ${especificacao.titulo}`, "",
        ...achados.map((a) => `- ${a.ok ? "OK " : "FALHA"} ${a.id} ${a.txt}`), ""].join("\n");
      mkdirSync(join(w, "pareceres"), { recursive: true }); writeFileSync(join(w, caminho), texto);
      git(w, ["add", caminho], agente); if (git(w, ["status", "--porcelain"])) git(w, ["commit", "-q", "-m", `parecer ${ordem.codigo}`], agente);
      git(w, ["push", "-q", "origin", "main"]); const cp = git(w, ["rev-parse", "HEAD"]), sha = createHash("sha256").update(texto).digest("hex");
      const cab = `PARECER: ${veredito} ordem=${ordem.codigo} commit=${entrega.commit} parecer=laboratorio/pareceres@${cp}/${caminho} sha256=${sha}`;
      return { veredito, achados, detalhe: `${cab}\n${achados.filter((a) => !a.ok).map((a) => `${a.id}: ${a.txt}`).join("\n")}`.trim(),
        medidas: { antes: mA.estilos[bt], depois: mD.estilos[bt], contraste: ctr } };
      } finally { rmSync(w, { recursive: true, force: true }); }
    },
  };
}
