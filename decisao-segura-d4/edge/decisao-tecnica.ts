// D4 · aprovação técnica (ordem de 22/12, item 3) — tarefa SEM prévia visual. PROPOSTA, NÃO IMPLANTADA. Contrato: ../CONTRATO-TECNICA.md
// O executor entrega, no próprio commit, um RELATORIO-TECNICO/1 (.json). O servidor não acredita nele: confere a lista de arquivos com o GitHub,
// o hash de cada evidência e a presença de riscos e reversão, e monta o texto que o Renato lê. O hash DESSE texto entra na assinatura.
// Alteração que mexe em tela não passa por aqui.
// deno-lint-ignore-file no-explicit-any
import { caminhoOk, type Leitor, Recusa, sha256, texto } from "./decisao-maestro.ts";
// arquivo que é tela por natureza: exige prévia. Código (.js, .ts) pode ou não mexer em tela: o relatório declara e o Renato vê o aviso
const DE_TELA = /\.(html?|css|scss|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf)$/i, PODE_SER_TELA = /\.(m?js|jsx|tsx?|vue|svelte)$/i, SERVIDOR = /^supabase\/|(^|\/)testes?\/|\.test\./;
const CAMPOS = ["formato", "tarefa", "ordem", "demanda", "sem_previa", "efeito_na_tela", "resumo", "alteracoes", "testes", "riscos", "reversao"];
const GRAVIDADE = ["baixo", "medio", "alto"], SITUACAO: Record<string, string> = { added: "novo", modified: "alterado", removed: "apagado", renamed: "renomeado", copied: "copiado", changed: "alterado" };
const t = (x: unknown, nome: string, min: number, max: number) => { const s = typeof x === "string" ? x.trim() : ""; if (s.length < min || s.length > max || /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/.test(s)) throw new Recusa(422, `relatório: ${nome} precisa de ${min} a ${max} letras, sem caractere invisível`); return s.replace(/\s+/g, " "); };
const lista = (x: unknown, nome: string, max: number): any[] => { if (!Array.isArray(x) || !x.length || x.length > max || x.some((i) => !i || typeof i !== "object" || Array.isArray(i))) throw new Recusa(422, `relatório: ${nome} precisa de 1 a ${max} itens`); return x; };

export async function lerRelatorio(gh: Leitor, c: any, arquivo: string, base: string, demanda: string) {
  const bytes = await gh.arquivo(c.repositorio, c.commit, arquivo); if (!bytes) throw new Recusa(409, `o relatório ${arquivo} não existe no commit entregue`);
  let d: any; try { d = JSON.parse(texto(bytes, arquivo)); } catch (e) { if (e instanceof Recusa) throw e; throw new Recusa(422, "o relatório não é JSON válido"); }
  if (!d || typeof d !== "object" || d.formato !== "RELATORIO-TECNICO/1") throw new Recusa(422, "formato diferente de RELATORIO-TECNICO/1");
  const fora = Object.keys(d).find((k) => !CAMPOS.includes(k)); if (fora) throw new Recusa(422, "relatório: campo não aceito: " + fora.slice(0, 40));
  if (d.tarefa !== c.tarefa || d.ordem !== c.ordem || d.demanda !== demanda) throw new Recusa(409, "o relatório é de outra tarefa, ordem ou demanda");
  if (d.efeito_na_tela !== "nenhum") throw new Recusa(422, "alteração com efeito na tela precisa de prévia visual");
  const sem = t(d.sem_previa, "sem_previa", 15, 500), resumo = t(d.resumo, "resumo", 20, 2000), reversao = t(d.reversao, "reversao", 15, 1500);
  const testes = lista(d.testes, "testes", 60).map((x) => { if (x.resultado !== "aprovado") throw new Recusa(409, "há teste que não foi aprovado: " + String(x.nome).slice(0, 80)); if (!caminhoOk(x.evidencia) || !/^[0-9a-f]{64}$/.test(x.sha256 ?? "")) throw new Recusa(422, "relatório: cada teste precisa de evidencia (caminho) e sha256");
    return { nome: t(x.nome, "nome do teste", 5, 200), evidencia: x.evidencia as string, sha256: x.sha256 as string }; });
  const riscos = lista(d.riscos, "riscos", 30).map((x) => { if (!GRAVIDADE.includes(x.gravidade)) throw new Recusa(422, "relatório: gravidade é baixo, medio ou alto"); return { risco: t(x.risco, "risco", 10, 500), gravidade: x.gravidade as string, cuidado: t(x.cuidado, "cuidado", 10, 500) }; });
  const ditas = new Map(lista(d.alteracoes, "alteracoes", 299).map((x) => [String(x.arquivo), t(x.o_que, "o_que", 5, 300)]));
  // evidências: existem no commit e têm o hash citado
  for (const e of new Map(testes.map((x) => [x.evidencia + x.sha256, x])).values()) { const b = await gh.arquivo(c.repositorio, c.commit, e.evidencia); if (!b || await sha256(b) !== e.sha256) throw new Recusa(409, `a evidência ${e.evidencia} não existe no commit ou não tem o hash citado`); }
  // o que mudou de verdade, segundo o GitHub
  const mud = await gh.mudancas(c.repositorio, base, c.commit), provas = new Set(testes.map((x) => x.evidencia)), reais = mud.filter((m) => m.arquivo !== arquivo && !(provas.has(m.arquivo) && m.situacao === "added"));
  if (mud.some((m) => /[\p{C}\u2028\u2029]/u.test(m.arquivo + (m.antes ?? "")))) throw new Recusa(422, "há arquivo com nome ilegível na alteração");
  if (!reais.length) throw new Recusa(409, "o commit não altera nada além do relatório e das evidências");
  const tela = reais.find((m) => DE_TELA.test(m.arquivo) || DE_TELA.test(m.antes ?? "")); if (tela) throw new Recusa(422, `${tela.arquivo} é arquivo de tela: esta tarefa precisa de prévia visual`);
  const calada = reais.find((m) => !ditas.has(m.arquivo)); if (calada) throw new Recusa(409, "o relatório não cita um arquivo alterado: " + calada.arquivo);
  const inventada = [...ditas.keys()].find((a) => !mud.some((m) => m.arquivo === a)); if (inventada) throw new Recusa(409, "o relatório cita um arquivo que não mudou: " + inventada.slice(0, 200));
  const talvez = reais.filter((m) => PODE_SER_TELA.test(m.arquivo) && !SERVIDOR.test(m.arquivo)).map((m) => m.arquivo);
  const avisos = talvez.length ? [`Pode rodar no navegador; o executor declara que não muda a tela: ${talvez.join(", ")}`] : [];
  const linhas = ["APROVAÇÃO TÉCNICA, SEM PRÉVIA VISUAL", `Demanda ${demanda} · tarefa ${c.tarefa} · ordem ${c.ordem}`, `Projeto ${c.projeto} · ${c.repositorio}`, `Versão ${c.commit}`, `Comparada com ${base}`, "",
    "POR QUE NÃO HÁ PRÉVIA", sem, "", "O QUE MUDA", resumo, "", `ARQUIVOS ALTERADOS (${reais.length}, conferidos no GitHub)`,
    ...reais.map((m) => `- ${m.arquivo} [${SITUACAO[m.situacao] ?? m.situacao}${m.antes ? ", antes " + m.antes : ""}, +${m.mais} -${m.menos}]: ${ditas.get(m.arquivo)}`), "",
    `TESTES (${testes.length}, declarados pelo executor; arquivos de evidência conferidos)`, ...testes.map((x) => `- ${x.nome} · ${x.evidencia}`), "",
    "RISCOS", ...[...riscos].sort((a, b) => GRAVIDADE.indexOf(b.gravidade) - GRAVIDADE.indexOf(a.gravidade)).map((x) => `- [${x.gravidade}] ${x.risco} Cuidado: ${x.cuidado}`), "",
    "COMO DESFAZER", reversao, "", "PARECER INDEPENDENTE", `${c.parecer.resultado} por ${c.parecer.auditor} · ordem ${c.parecer.ordem}`, c.parecer.arquivo, ...(avisos.length ? ["", "ATENÇÃO", ...avisos] : [])];
  const apresentado = linhas.join("\n");
  return { texto: apresentado, dados: d, avisos, observado: { relatorio_sha256: await sha256(bytes), apresentado_sha256: await sha256(apresentado), arquivos: reais.length, arquivos_sha256: await sha256(JSON.stringify(mud)) } };
}
