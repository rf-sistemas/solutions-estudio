// D8 · SOL20-BOTAO-01 · etapa 6 — PRÉVIA local (no lugar da prévia do Solutions): renderiza a base e o commit APROVADO PELO AUDITOR,
// grava as imagens antes/depois e uma página de comparação, e um MANIFESTO com o sha256 de cada arquivo. A decisão do Renato precisa
// citar o sha256 do manifesto (decisão vinculada à prévia que ele viu, à ordem aprovada e ao commit).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { extrair } from "./git-lab.mjs";
import { acharRegra } from "./dev-simulado.mjs";
const sha = (b) => createHash("sha256").update(b).digest("hex");
export function criarPreviaLocal(lab, nav, { falhas = {} } = {}) {
  let n = 0;
  return {
    origem: "simulado", componente: "prévia local (D8, Chromium do Playwright)",
    async gerar({ demanda, aprovacao, base, repo, especificacao }) {
      n++; if (falhas.cair && n <= falhas.cair) throw Object.assign(new Error("falha ao gerar a prévia (simulada)"), { transitoria: true });
      const dir = join(lab.dir, "previas", demanda, aprovacao.commit.slice(0, 12));
      if (existsSync(join(dir, "manifesto.json"))) { const m = readFileSync(join(dir, "manifesto.json")); return { dir, manifesto: JSON.parse(m), manifesto_sha256: sha(m), repetida: true }; }
      mkdirSync(dir, { recursive: true });
      const [mA, mD] = [await nav.medir(extrair(lab, repo, base, join(dir, "_antes"))), await nav.medir(extrair(lab, repo, aprovacao.commit, join(dir, "_depois")))];
      const dD = join(dir, "_depois"), bt = "#" + acharRegra(readFileSync(join(dD, "index.html"), "utf8"), readFileSync(join(dD, "estilo.css"), "utf8"), especificacao.alvo.texto).id;
      const arq = { "antes.png": mA.pagina, "depois.png": mD.pagina, "botao-antes.png": mA.recortes[bt], "botao-depois.png": mD.recortes[bt] };
      for (const [k, v] of Object.entries(arq)) writeFileSync(join(dir, k), v);
      const medida = (m) => ({ cor: m.estilos[bt]["background-color"], altura: m.estilos[bt].height });
      const manifesto = { versao: "SOL20-PREVIA/1", demanda, ordem_aprovada: aprovacao.ordem, commit: aprovacao.commit, base, auditor: aprovacao.por, especificacao: especificacao.titulo,
        medidas: { antes: medida(mA), depois: medida(mD) }, arquivos: Object.fromEntries(Object.entries(arq).map(([k, v]) => [k, sha(v)])), simulado: true };
      const texto = JSON.stringify(manifesto, null, 1); writeFileSync(join(dir, "manifesto.json"), texto);
      writeFileSync(join(dir, "previa.html"), `<!doctype html><meta charset=utf-8><title>Prévia ${demanda}</title><style>body{font-family:Arial;margin:20px}img{max-width:100%;border:1px solid #ccc}.g{display:grid;grid-template-columns:1fr 1fr;gap:16px}</style>
<h1>Prévia para decisão — ${demanda} (laboratório, SIMULADO)</h1><p>${especificacao.titulo}. Commit ${aprovacao.commit} aprovado pelo auditor na ordem ${aprovacao.ordem}.</p>
<div class=g><div><h2>Antes</h2><p>cor ${manifesto.medidas.antes.cor}, altura ${manifesto.medidas.antes.altura}</p><img src="botao-antes.png"><img src="antes.png"></div>
<div><h2>Depois</h2><p>cor ${manifesto.medidas.depois.cor}, altura ${manifesto.medidas.depois.altura}</p><img src="botao-depois.png"><img src="depois.png"></div></div>
<p>Manifesto sha256: ${sha(texto)}</p>`);
      return { dir, manifesto, manifesto_sha256: sha(texto), repetida: false };
    },
  };
}
