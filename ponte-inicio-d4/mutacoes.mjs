// node ponte-inicio-d4/mutacoes.mjs  (SO=M21,M30 roda só essas) — estraga uma linha por vez numa CÓPIA de ponte/v2 e confere que inicio.test.mjs reprova.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), V2 = path.join(RAIZ, "ponte/v2");
const M = [
  ["inicio.mjs", 'o.pode_executar === true && ', '', "aceita ordem não conferida"],
  ["inicio.mjs", 'o.ord?.para === agente && ', '', "aceita ordem sem destinatário/de outro agente"],
  ["inicio.mjs", 'o.estado === "acionada" && ', '', "regride ordem já recebida ou em execução"],
  ["inicio.mjs", ' && o.codigo === o.ord?.ordem_id', '', "código do banco diferente do assinado"],
  ["inicio.mjs", 'peso(a) - peso(b)', 'peso(b) - peso(a)', "prioridade invertida"],
  ["inicio.mjs", '?? PESO.normal', '?? -1', "prioridade desconhecida passa na frente"],
  ["inicio.mjs", 'if (extra.length) throw', 'if (false) throw', "iniciar aberto leva texto"],
  ["inicio.mjs", 'if (p?.acao !== "iniciar") return false;', '', "qualquer ação sem cifra"],
  ["inicio.mjs", 'if (!sessao) return', 'if (false) return', "grava sem sessão real"],
  ["inicio.mjs", 'if (!sessao) throw', 'if (false) throw', "fases sem sessão real"],
  ["inicio.mjs", 'saida.ordens.status !== 200 || ', '', "usa ordens de resposta com erro"],
  ["inicio.mjs", 'v.some((f, k) => f !== ABERTURA[i + k])', 'false', "fases fora da sequência"],
  ["inicio.mjs", 'if (ok && p.tarefa)', 'if (p.tarefa)', "lê a tarefa mesmo com recusa"],
  ["inicio.mjs", 'const status = ultima ? ultima.status : 200', 'const status = ultima ? 201 : 200', "diz 201 com recusa"],
  ["inicio.mjs", 'o.conferida = v.ok;', 'v.ok = true; o.conferida = v.ok;', "ignora a assinatura da ordem"],
  ["inicio.mjs", 'if (!CODIGO.test(String(p.codigo || "")))', 'if (false)', "código de ordem livre na rota"],
  ["executar.mjs", 'if (!conferirPedido(p, c.assinatura_ed25519)) throw', 'if (false) throw', "assinatura do pedido não conferida"],
  ["executar.mjs", 'em < Date.now() - VALIDADE_MS || ', '', "pedido vencido aceito"],
  ["executar.mjs", '|| feitos.has(id)', '', "pedido repetido processado de novo"],
  ["executar.mjs", 'cifra: cifrar(r, c.cifra_x25519) }', 'cifra: cifrar(r, c.cifra_x25519), aberto: r }', "resposta em aberto no ramo público"],
  ["executar.mjs", ' && !podeSemCifra(p)) throw', ' && false) throw', "cifra deixa de ser obrigatória"],
  // E-1 e E-2
  ["inicio.mjs", 'if (lista.some((o) => o.pode_executar &&', 'if (false && lista.some((o) => o.pode_executar &&', "E-1: iniciar marca segunda ordem"],
  ["inicio.mjs", '&& minha !== false) return', ') return', "E-1: outra sessão continua ordem recebida"],
  ["inicio.mjs", 'o.estado === "em_execucao" && minha ? []', 'o.estado === "em_execucao" ? []', "E-1: outra sessão recebe 200 em ordem em execução"],
  ["inicio.mjs", 'if (gravarFases.length && gravarFases[0] !== faltam[0]) return', 'if (false) return', "E-1: salto de fase"],
  ["inicio.mjs", 'lista.filter((f) => faltam.includes(f)), ja', 'lista.slice(), ja', "E-1: repete fase já gravada"],
  ["inicio.mjs", 'if (!faltam) return nada(', 'if (!faltam && !o) return nada(', "E-1: ignora ordem que não é da sessão"],
  ["inicio.mjs", 'if (o?.pode_executar !== true || o.ord?.para !== agente || o.codigo !== o.ord?.ordem_id) return null;', '', "E-1: próximas fases em ordem não conferida"],
  ["inicio.mjs", '...(ultima?.incerto ? { incerto: true } : {})', '', "E-2: não avisa que é incerto"],
  ["inicio.mjs", '"PONTE-DONA/1:" + x.join("|")', '"PONTE-DONA/1:" + x[0]', "dona não depende da sessão"],
  ["inicio.mjs", 'if (!ok) break;', '', "segue depois da recusa ou da incerteza"],
  ["inicio.mjs", 'if (!ok) break;', 'if (!ok && !incerto) break;', "N-1: grava execucao logo depois de sessao_iniciada incerta"],
  ["inicio.mjs", 'ABERTURA[Math.max(0, ABERTURA.indexOf(fase) - 1)]', 'fase', "N-1: fase incerta anotada como gravada (defeito da 278e121)"],
  ["inicio.mjs", 'else if (incerto) reg.anotar', 'else if (false) reg.anotar', "N-1: incerteza na recebida perde a dona"],
  ["inicio.mjs", 'incerto = !r || r.status >= 500', 'incerto = !r', "N-1: 5xx deixa de ser incerto"],
  ["inicio.mjs", 'incerto = !r || r.status >= 500', 'incerto = !ok', "N-1: recusa certa tratada como incerta"],
  ["inicio.mjs", 'if (ok) reg.anotar(codigo, sessao, fase);', 'if (ok) reg.anotar(codigo, sessao, "recebida");', "N-1: fase confirmada não é anotada e se repete"],
  ["inicio.mjs", 'n >= 1 ? 2 : 1', '2', "N-1: execucao liberada sem sessao_iniciada confirmada"],
  ["executar.mjs", '${base.em}${marca}', '${base.em}', "livro sem a dona"],
  ["agente.mjs", 'if (conteudo?.resultado?.chave_pedido)', 'if (false)', "'ler' mostra a chave"],
  ["sessao.mjs", '["fase", "fases", "iniciar"]', '["fase"]', "agente não põe a sessão nos pedidos novos"],
];
const lote = (dir, filtro) => new Promise((ok) => { const p = spawn(process.execPath, ["--test", "--test-name-pattern=" + filtro, path.join(V2, "inicio.test.mjs")], { env: { ...process.env, PONTE_V2: dir } }); let stdout = ""; p.stdout.on("data", (x) => stdout += x); p.stderr.resume(); p.on("close", (status) => ok({ status, stdout })); });
/** primeiro os testes puros (rápidos); os de ponta a ponta só se nenhum puro reprovar */
const roda = async (dir) => { const r = await lote(dir, "^IN-"); return r.status !== 0 ? r : lote(dir, "^PP-"); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "mut-")), copia = (n) => { const d = path.join(TMP, String(n)); fs.cpSync(V2, d, { recursive: true }); return d; };
async function uma(i) {
  if (i < 0) { const r = await roda(copia("controle")); return { ruim: r.status !== 0, txt: `CONTROLE sem mutação: ${r.status === 0 ? "passa" : "REPROVA"}` }; }
  const [arq, de, para, nome] = M[i], f = path.join(copia(i), arq), s = fs.readFileSync(f, "utf8"), id = "M" + String(i + 1).padStart(2, "0");
  if (s.split(de).length !== 2) return { ruim: true, txt: `${id} ALVO NÃO É ÚNICO: ${nome}` };
  fs.writeFileSync(f, s.replace(de, () => para)); const r = await roda(path.dirname(f)), q = [...r.stdout.matchAll(/^not ok \d+ - (\S+)/gm)].map((x) => x[1]);
  return { ruim: r.status === 0, txt: `${id} ${r.status === 0 ? "SOBREVIVEU" : "pega"} · ${nome} · ${q.join(",")}` };
}
const SO = process.env.SO?.split(","), fila = M.map((_, i) => i).filter((i) => !SO || SO.includes("M" + String(i + 1).padStart(2, "0"))), saida = [], total = fila.length; fila.unshift(-1);
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.availableParallelism() - 1)) }, async () => { while (fila.length) { const i = fila.shift(); saida[i + 1] = await uma(i); } }));
fs.rmSync(TMP, { recursive: true, force: true });
for (const x of saida) if (x) console.log(x.txt);
const ruins = saida.filter((x) => x?.ruim).length; console.log(`${total} mutações, ${ruins} problema(s)`); process.exit(ruins ? 1 : 0);
