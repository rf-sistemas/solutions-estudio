// D8 · laboratório da assinatura NO NAVEGADOR (pedido do Renato/Joana, 22/12 18:38Z): gera o "retrato" inicial a partir do laboratório REAL.
// Roda o piloto oficial pelo laboratório do D8 (Maestro do D1, fluxo do D8, Central do D4 @f977c0e em Postgres 16 descartável) até
// "aguardando o Renato" e grava, para a página: o banco da Central (pg_dump --inserts), o GitHub fictício (todos os ramos e arquivos dos
// repositórios git do laboratório), a chave fictícia da passkey e a configuração da tela (tarefa, demanda, pedido).
// Uso: bash estudio-integrado/sol20-botao-01/bin/central-d4.sh node navegador/gerar-retrato.mjs <pasta-de-saída>
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro } from "../adaptador-previa/adaptador-maestro.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
import { REPO_LAB, TELA, D4 } from "../decisao-d4/central-d4-lab.mjs";

const SAIDA = process.argv[2]; if (!SAIDA) throw new Error("uso: gerar-retrato.mjs <pasta>"); mkdirSync(SAIDA, { recursive: true });
const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const M = await carregarMaestro(), L = await montarLaboratorio({ decisao: "d4" }), f = L.fluxo();
const { pedido } = await f.solicitar({ texto: PILOTO, chave: "SOL20-BOTAO-01-NAVEGADOR" }); await f.ciclo();
const dm = "DM-" + pedido.codigo, fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M, fluxo: f, d4: L.d4 });
const ped = (await ad.ler(dm)).pedido;
const fl = JSON.parse(readFileSync(join(fluxoDir, "fluxo.json"), "utf8")), est = JSON.parse(fl.maestro).estado.demandas.find((d) => d.id === dm);
const d4 = JSON.parse(readFileSync(join(fluxoDir, "d4.json"), "utf8")), tarefa = L.d4.tarefaD4(est.tarefa);   // a tarefa NA CENTRAL do D4
const sit = await L.d4.situacao({ tarefa: est.tarefa }); if (!tarefa || !sit) throw new Error("Central do D4 sem a tarefa do piloto");

// banco da Central do D4, como está agora
const [cmd, ...base] = process.env.D4_PSQL.replace(/^psql -X/, "pg_dump").split(" ");
writeFileSync(join(SAIDA, "banco.sql"), execFileSync(cmd, [...base, "-d", d4.banco, "--no-owner", "--no-privileges", "--inserts"], { maxBuffer: 1 << 28 }).toString().split("\n").filter((l) => !l.startsWith("\\")).join("\n")
  // o endereço do HML aparece em textos de configuração do D4; no navegador nada é chamado, mas o retrato não leva o endereço real
  .replaceAll("lxotkjkthjviuectamtl.supabase.co", "hml.laboratorio.invalid")
  // e-mail de login: fictício (o ambiente-navegador.mjs devolve o mesmo)
  .replaceAll("renato.couto@rflogistica.com.br", "renato.couto@laboratorio.invalid")
  // segredos do cofre do laboratório (aleatórios do base.sh do D4, sem uso na tela de assinatura): trocados por marcadores
  .replace(/^(INSERT INTO vault\.secrets VALUES \('[^']*', '[^']*', )'[^']*'/gm, "$1'ficticio-sem-uso-no-navegador'"));

// GitHub fictício: para cada repositório (nome do D4), todos os ramos, os apelidos e os arquivos de todos os commits
const gh = { repos: {}, apelidos: d4.apelidos };
for (const [repo, rel] of Object.entries(REPO_LAB)) {
  const g = (...a) => execFileSync("git", ["--git-dir", L.lab.bare(rel), ...a], { maxBuffer: 1 << 26 });
  const ramos = Object.fromEntries(g("for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads").toString().trim().split("\n").map((l) => l.split(" ")).map(([r, s]) => [r, s]));
  const commits = g("rev-list", "--all").toString().trim().split("\n"), arquivos = {}, bases = {};
  for (const c of commits) {
    for (const p of g("ls-tree", "-r", "--name-only", c).toString().trim().split("\n").filter(Boolean)) arquivos[`${c}/${p}`] = g("show", `${c}:${p}`).toString("base64");
    try { bases[c] = g("merge-base", "main", c).toString().trim(); } catch {}
  }
  gh.repos[repo] = { ramos, arquivos, bases };
}
writeFileSync(join(SAIDA, "github.json"), JSON.stringify(gh));
const { CHAVE_TESTE, assinarPasskey } = await import(join(process.env.D4_RAIZ, "decisao-segura-d4/testes/apoio/assinar.mjs"));
// o registro da chave que a Central lê em raw.githubusercontent (o mesmo que central-d4-lab.mjs monta) e a chave privada FICTÍCIA em JWK,
// derivada da frase pública do D4 (assinar.mjs), para a página assinar com WebCrypto
const { createHash, createECDH } = await import("node:crypto"), h = (x) => createHash("sha256").update(x).digest("hex"), b64u = (b) => Buffer.from(b).toString("base64url");
const imp = h(Buffer.from(CHAVE_TESTE.spki, "base64url")).slice(0, 32);
const chave = { v: 1, humano: "renato.couto", alg: -7, ...CHAVE_TESTE, impressao: imp, desde: "2026-12-01T00:00:00Z", posse: assinarPasskey(JSON.stringify({ v: "PTS-POSSE/1", impressao: imp, humano: "renato.couto" })) };
const d = createHash("sha256").update("D4 · Demanda 20 · passkey FICTÍCIA de laboratório (sem valor real)").digest(), e = createECDH("prime256v1"); e.setPrivateKey(d); const pub = e.getPublicKey();
const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)), d: b64u(d) };
writeFileSync(join(SAIDA, "config.json"), JSON.stringify({ tarefa, demanda: dm, tela: TELA, largura: 1280, pedido: ped, d4: D4.commit, gerado_em: new Date().toISOString(), chave_teste: CHAVE_TESTE, chave, jwk_ficticia: jwk, publicacao: sit.publicacao?.estado ?? null }, null, 1));
console.log("retrato:", dm, tarefa, Object.keys(gh.repos).map((r) => `${r}: ${Object.keys(gh.repos[r].ramos).length} ramos, ${Object.keys(gh.repos[r].arquivos).length} arquivos`).join("; "));
await fecharNavegador(); process.exit(0);
