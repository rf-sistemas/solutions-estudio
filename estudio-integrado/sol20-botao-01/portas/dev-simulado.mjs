// D8 · SOL20-BOTAO-01 · etapa 4 — DESENVOLVEDOR SIMULADO. Faz a mudança DE VERDADE no repositório fictício (git local):
// acha o botão pelo texto no index.html, acha a regra CSS da classe dele e troca SÓ as propriedades da especificação. Commit no ramo
// da própria ordem (entrega/<código da ordem>, regra E-6 do D1), push no bare do laboratório, e a conclusão leva a linha ENTREGA.
// Idempotente: se o ramo da ordem já tem o commit dela, devolve o mesmo (retomada não cria segundo commit).
// Falhas injetáveis (só para teste): cair_antes_do_commit (n vezes), cor_errada, altera_outro, sem_entrega; so_em = finalidade onde vale.
// Correção: refaz a mudança a partir da MESMA base (main), no ramo da ordem de correção.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { git } from "./git-lab.mjs";
const REPO = "laboratorio/app-ficticio";
export function acharRegra(html, css, textoBotao) {
  const b = [...html.matchAll(/<button\b([^>]*)>\s*([^<]*?)\s*<\/button>/g)].find((m) => m[2] === textoBotao);
  if (!b) throw new Error(`botão "${textoBotao}" não encontrado no index.html`);
  const classe = (b[1].match(/class="([^"]+)"/) || [])[1]?.split(/\s+/)[0], id = (b[1].match(/id="([^"]+)"/) || [])[1];
  if (!classe) throw new Error(`botão "${textoBotao}" sem classe`);
  const re = new RegExp(`(^|\\n)(\\.${classe}\\s*\\{)([^}]*)(\\})`), m = css.match(re);
  if (!m) throw new Error(`regra .${classe} não encontrada no CSS`);
  return { classe, id, re, corpo: m[3] };
}
export function criarDevSimulado(lab, { agentes = {} } = {}) {
  const cont = {};
  return {
    origem: "simulado", componente: "desenvolvedor-simulado (D8, git local)",
    async executar({ agente, ordem, especificacao, base }) {
      let f = agentes[agente]?.falhas || {};
      if (f.so_em && !ordem.texto.includes(`[finalidade: ${f.so_em}]`)) f = {};   // falha injetada só na ordem indicada (ex.: só na 1ª execução)
      const ramo = "entrega/" + ordem.codigo.toLowerCase(), bare = lab.bare(REPO);
      // CA-7: pasta de trabalho NOVA a cada tentativa (um processo morto no meio de um git deixa index.lock só na pasta dele)
      mkdirSync(join(lab.dir, "trabalho"), { recursive: true }); const w = mkdtempSync(join(lab.dir, "trabalho", `${agente}-${ordem.codigo}-`)); git(w, ["clone", "-q", bare, "."]);
      try {
      git(w, ["fetch", "-q", "origin", "+refs/heads/*:refs/remotes/origin/*"]);
      const remoto = git(w, ["ls-remote", "--heads", "origin", ramo]).split("\t")[0];
      if (remoto && git(w, ["log", "-1", "--format=%s", remoto]).includes(ordem.codigo)) return conclusao(remoto, true);   // já entregue
      git(w, ["checkout", "-q", "-f", "-B", ramo, base]); git(w, ["clean", "-qfdx"]);
      const html = readFileSync(join(w, "index.html"), "utf8"), cssArq = join(w, "estilo.css"); let css = readFileSync(cssArq, "utf8");
      const r = acharRegra(html, css, especificacao.alvo.texto); let corpo = r.corpo;
      for (const m of especificacao.mudancas) {
        const valor = f.cor_errada && m.propriedade === "background-color" ? "#1d4ed9" : m.para;
        const reP = new RegExp(`((?:^|[\\s;])${m.propriedade}\\s*:\\s*)[^;]+;`);
        if (!reP.test(corpo)) throw new Error(`propriedade ${m.propriedade} não existe em .${r.classe}`);
        corpo = corpo.replace(reP, `$1${valor};`);
      }
      css = css.replace(r.re, (_, a, b, __, d) => a + b + corpo + d);
      if (f.altera_outro) css = css.replace(/h1 \{ margin: 0 0 4px; font-size: 22px; \}/, "h1 { margin: 0 0 4px; font-size: 24px; }");
      writeFileSync(cssArq, css);
      cont[agente] = (cont[agente] || 0) + 1;
      if (f.cair_antes_do_commit && cont[agente] <= f.cair_antes_do_commit) throw Object.assign(new Error(`${agente} caiu antes do commit (falha simulada)`), { transitoria: true });
      git(w, ["add", "estilo.css"], agente);
      git(w, ["commit", "-q", "-m", `${ordem.codigo}: ${especificacao.titulo}`], agente);
      const sha = git(w, ["rev-parse", "HEAD"]); git(w, ["push", "-q", "origin", `${ramo}:${ramo}`]);
      return conclusao(sha, false);
      } finally { rmSync(w, { recursive: true, force: true }); }
      function conclusao(sha, retomada) {
        const linha = f.sem_entrega ? "pronto, mudei o botão" : `ENTREGA: repo=${REPO} ramo=${ramo} commit=${sha}`;
        return { commit: sha, ramo, retomada, detalhe: `Concluído no laboratório (simulado): ${especificacao.titulo}.\n${linha}` };
      }
    },
  };
}
