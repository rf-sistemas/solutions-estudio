// Gera os exemplos SINTÉTICOS do MAESTRO/1 (protocolo/maestro/exemplos/). Nada aqui é ordem, tarefa, commit ou chave real:
// ordem ORD-20990101-EXEMPLO1, tarefa TSK-20990101-EXEMPL, commits = sha1 de textos fixos, chaves Ed25519 geradas na hora
// (só a pública é gravada; a privada é descartada ao fim). Rodar: node protocolo/maestro/teste/gerar-exemplos.mjs
import fs from "node:fs";
import path from "node:path";
import { createHash, webcrypto } from "node:crypto";
import { assinar, sha256hex, canon, impressaoDe } from "../maestro-core.mjs";

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "exemplos");
const S = webcrypto.subtle;
const sha1 = (s) => createHash("sha1").update(s).digest("hex");
const ORDEM = "ORD-20990101-EXEMPLO1", TAREFA = "TSK-20990101-EXEMPL", RAMO = "entrega/ord-20990101-exemplo1";
const REPO = "rf-sistemas/solutions-estudio";

async function par(agente, identidade) {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const der = Buffer.from(await S.exportKey("spki", k.publicKey));
  const pem = "-----BEGIN PUBLIC KEY-----\n" + der.toString("base64") + "\n-----END PUBLIC KEY-----\n";
  return { privada: k.privateKey, publico: { agente, identidade, assinatura_ed25519: pem, impressao: impressaoDe(pem), ativa: true, obs: "SINTÉTICA — só para exemplos e testes" } };
}
const d1 = await par("dev1-claude", "sintetico-d1"), d3 = await par("desenvolvedor-3", "sintetico-d3");
const leitura = (seq, estado, lido_em) => ({ tarefa_proximo_seq: seq, ordem_estado: estado, lido_em, estado_sha256: sha256hex(canon({ tarefa: TAREFA, seq, ordem: ORDEM, estado })) });
const semCusto = { medicao: "nao_medido", fonte: "sessão do plano (sem medição por chamada)", usd: 0, chamadas: 0, sessoes: 1, tempo_ms: 0 };
const c1 = sha1("exemplo maestro commit 1"), c2 = sha1("exemplo maestro commit 2"), s3 = sha1("exemplo suite d3");
const testes = (n) => ({ resultado: "aprovado", ambiente: "local", comando: "node --test protocolo/maestro/teste/", itens: [{ nome: "schema", resultado: "ok" }, { nome: "regras M1..M14", resultado: "ok", detalhe: `${n} casos` }] });
const evid = (commit, em) => [{ tipo: "commit", ref: `${REPO}@${commit}`, sha256: sha256hex(commit), em }];

const entrega = await assinar({
  versao: "MAESTRO/1", tipo: "entrega", ordem: ORDEM, tarefa: TAREFA, de: "dev1-claude", para: "desenvolvedor-3", em: "2099-01-01T10:00:00Z",
  chave_idempotencia: "exemplo1:entrega:1", em_resposta_a: null, leitura: leitura(5, "em_execucao", "2099-01-01T09:59:30Z"),
  corpo: { alvo: { repositorio: REPO, ramo: RAMO, commit: c1 }, arquivos: ["exemplo/a.mjs", "exemplo/a.test.mjs"], testes: testes(10),
    evidencias: evid(c1, "2099-01-01T09:58:00Z"), criterio_pronto: "testes de esquema passam", instrucoes_revisao: "git fetch origin " + RAMO + " && node --test" },
  custo: semCusto }, d1.privada, "sintetico-d1", d1.publico.impressao);

const parecerReprovado = await assinar({
  versao: "MAESTRO/1", tipo: "parecer", ordem: ORDEM, tarefa: TAREFA, de: "desenvolvedor-3", para: "dev1-claude", em: "2099-01-01T11:00:00Z",
  chave_idempotencia: "exemplo1:parecer:1", em_resposta_a: entrega.id, leitura: leitura(6, "em_execucao", "2099-01-01T10:59:00Z"),
  corpo: { veredito: "reprovado", alvo: entrega.corpo.alvo, suite: { repositorio: "rf-sistemas/solutions-tests", commit: s3 },
    achados: [
      { id: "A1", severidade: "bloqueante", titulo: "validação aceita commit abreviado", detalhe: "exemplo sintético", arquivo: "exemplo/a.mjs", linha: 12, correcao_exigida: true },
      { id: "A2", severidade: "menor", titulo: "mensagem de erro sem código da regra", correcao_exigida: true },
      { id: "N1", severidade: "nota", titulo: "sugestão de nome", correcao_exigida: false }],
    evidencias: [{ tipo: "relatorio", ref: "rf-sistemas/solutions-tests@" + s3 + ":relatorios/exemplo.md", sha256: sha256hex("relatorio exemplo"), em: "2099-01-01T10:58:00Z" }] },
  custo: semCusto }, d3.privada, "sintetico-d3", d3.publico.impressao);

const correcao = await assinar({
  versao: "MAESTRO/1", tipo: "correcao", ordem: ORDEM, tarefa: TAREFA, de: "dev1-claude", para: "desenvolvedor-3", em: "2099-01-01T12:00:00Z",
  chave_idempotencia: "exemplo1:correcao:1", em_resposta_a: parecerReprovado.id, leitura: leitura(7, "em_execucao", "2099-01-01T11:59:00Z"),
  corpo: { ciclo: 1, atende: [
      { achado: "A1", situacao: "corrigido", justificativa: "padrão exige 40 hex; teste novo" },
      { achado: "A2", situacao: "contestado", justificativa: "a mensagem já traz o código M1; ver teste" }],
    entrega: { ...entrega.corpo, alvo: { ...entrega.corpo.alvo, commit: c2 }, evidencias: evid(c2, "2099-01-01T11:58:00Z"), testes: testes(12) } },
  custo: semCusto }, d1.privada, "sintetico-d1", d1.publico.impressao);

const parecerAprovado = await assinar({
  versao: "MAESTRO/1", tipo: "parecer", ordem: ORDEM, tarefa: TAREFA, de: "desenvolvedor-3", para: "dev1-claude", em: "2099-01-01T13:00:00Z",
  chave_idempotencia: "exemplo1:parecer:2", em_resposta_a: correcao.id, leitura: leitura(8, "em_execucao", "2099-01-01T12:59:00Z"),
  corpo: { veredito: "aprovado_com_ressalvas", alvo: correcao.corpo.entrega.alvo, suite: { repositorio: "rf-sistemas/solutions-tests", commit: s3 },
    achados: [{ id: "N1", severidade: "nota", titulo: "sugestão de nome (mantida)", correcao_exigida: false }],
    evidencias: [{ tipo: "relatorio", ref: "rf-sistemas/solutions-tests@" + s3 + ":relatorios/exemplo-2.md", sha256: sha256hex("relatorio exemplo 2"), em: "2099-01-01T12:58:00Z" }] },
  custo: semCusto }, d3.privada, "sintetico-d3", d3.publico.impressao);

const impedimento = await assinar({
  versao: "MAESTRO/1", tipo: "impedimento", ordem: ORDEM, tarefa: TAREFA, de: "dev1-claude", para: "joana", em: "2099-01-01T14:00:00Z",
  chave_idempotencia: "exemplo1:impedimento:1", em_resposta_a: null, leitura: leitura(9, "em_execucao", "2099-01-01T13:59:00Z"),
  corpo: { falta: "repositório de exemplo fora do ambiente da rotina", de_quem: "renato" }, custo: semCusto }, d1.privada, "sintetico-d1", d1.publico.impressao);

fs.mkdirSync(DIR, { recursive: true });
const gravar = (n, v) => fs.writeFileSync(path.join(DIR, n), JSON.stringify(v, null, 2) + "\n");
gravar("chaves-sinteticas.json", { aviso: "chaves PÚBLICAS sintéticas; as privadas foram descartadas na geração", chaves: { "sintetico-d1": d1.publico, "sintetico-d3": d3.publico } });
gravar("ordem-sintetica.json", { codigo: ORDEM, tarefa: TAREFA, para: "dev1-claude", tipo: "executar", pode_executar: true, obs: "SINTÉTICA — forma da saída da ponte {acao:ordens}" });
gravar("01-entrega.json", entrega);
gravar("02-parecer-reprovado.json", parecerReprovado);
gravar("03-correcao.json", correcao);
gravar("04-parecer-aprovado.json", parecerAprovado);
gravar("05-impedimento.json", impedimento);
console.log("exemplos gerados em", DIR);
