#!/usr/bin/env node
// Modelo de inclusão de um desenvolvedor novo (DEV102, isolamento, D7). Gera, SEM criar nada no GitHub:
//   1. o cadastro REGISTRO-AGENTES/2 (proposto, bloqueado, identidade pendente), validado pelas regras da entrega 4;
//   2. a entrada de segregação SEGREGACAO-DEV/1 (a mesma que o laboratório consome);
//   3. o rascunho do manifesto do GitHub App individual (não registrado; registrar é do Renato);
//   4. o rascunho do ruleset do repositório público (só o ramo do desenvolvedor, bypass só para o App dele);
//   5. a lista de repositórios do projeto Claude do desenvolvedor.
//   node novo-desenvolvedor.mjs --dev D8 --papel revisor [--em <ISO>] [--saida <dir>]
// Papéis e classes vêm do registro (ESCRITA_POR_PAPEL): executor e infraestrutura gravam em "execucao"; auditor e revisor em "auditoria".
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as R from "../../registro-agentes/registro-core.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), REG = path.join(AQUI, "../../registro-agentes");
const lerJ = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

export function gerar({ dev, papel, em }, regDir = REG) {
  if (!/^D([1-9][0-9]?)$/.test(dev)) throw new Error("dev deve ser D<n>");
  if (!R.PAPEIS.includes(papel) || papel === "a_definir") throw new Error(`papel inválido: ${papel}`);
  const n = dev.slice(1), id = `desenvolvedor-${n}`, ramo = `claude/d${n}-*`, escopo = lerJ(path.join(regDir, "escopo.json"));
  const classes = R.ESCRITA_POR_PAPEL[papel];
  const repos = Object.entries(escopo.repositorios);
  const escrita = repos.filter(([, c]) => classes.includes(c.classe)).map(([r]) => r).slice(0, 1); // um repositório de trabalho por padrão
  const leitura = repos.filter(([, c]) => c.classe !== "canal").map(([r]) => r); // canal (envelopes cifrados) nunca por padrão
  const quando = em || "2026-12-20T00:00:00Z";
  const cadastro = {
    versao: R.VERSAO, id, apelido: dev, papel, situacao: "proposto", emissor_pts: null,
    identidades: [{ nome: `d${n}-${papel}`, estado: "pendente", assinatura_ed25519: null, cifra_x25519: null, impressao: null, criada_em: null, valida_ate: null, encerrada_em: null, motivo: null,
      fonte: "pendente: modelo; nenhuma chave nem App é criado pelo modelo" }],
    alcance: leitura.map((r) => ({ repositorio: r, uso: "trabalho", canal_id: null, leitura: true, escrita_ramos: escrita.includes(r) ? [ramo] : [], canal_ramos: [],
      prova: { ref: "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)", em: quando } })),
    alcance_negado: [], canais: [], ordens: { tipos: [], previstos: [] },
    limites: { teto_24h: 1, max_janela: 1, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado: true, motivo: "proposto pelo modelo: sem identidade, sem canal e sem decisão do Renato" },
    historico: [{ seq: 1, em: quando, acao: "cadastro", por: "modelo novo-desenvolvedor", ref: "DEV102 isolamento, item 4", detalhe: `proposto e bloqueado; papel ${papel}` }],
  };
  const segregacao = { versao: "SEGREGACAO-DEV/1", dev, agente: id, papel, ativa: false,
    identidade: { tipo: "github_app", nome_previsto: `maestro-d${n}`, criada: false },
    escrita: Object.fromEntries(escrita.map((r) => [r, [ramo]])), leitura };
  const manifesto = { _leia: "RASCUNHO. Não registrado. Registrar um GitHub App é do Renato (sem custo); a chave privada do App é credencial nova e só nasce com autorização.",
    name: `maestro-d${n}`, url: "https://github.com/rf-sistemas", public: false, hook_attributes: { active: false },
    default_permissions: { contents: escrita.length ? "write" : "read", metadata: "read" }, default_events: [],
    instalacao: { repositorios_selecionados: [...new Set([...escrita, ...leitura])] } };
  const publicos = escrita.filter((r) => r === "rf-sistemas/solutions-estudio"); // só o público aceita ruleset no Free
  const ruleset = publicos.length ? { _leia: "RASCUNHO, não aplicado. Repositório público: rulesets valem no Free. O id do App só existe depois do registro.",
    repositorio: publicos[0], name: `ramo-exclusivo-d${n}`, target: "branch", enforcement: "active",
    conditions: { ref_name: { include: [`refs/heads/${ramo.replace("*", "**")}`], exclude: [] } },
    rules: [{ type: "creation" }, { type: "update" }, { type: "deletion" }, { type: "non_fast_forward" }],
    bypass_actors: [{ actor_type: "Integration", actor_id: `<id do App maestro-d${n}>`, bypass_mode: "always" }] } : null;
  const projeto = { _leia: "Projeto Claude do desenvolvedor: anexar só estes repositórios (Project settings > resources). A sessão fica presa a eles pelo proxy.", repositorios: [...new Set([...escrita, ...leitura])] };
  return { cadastro, segregacao, manifesto, ruleset, projeto };
}

/** Confere o modelo com as regras vigentes do registro (entrega 4), sem gravar nada no registro. */
export function conferir(saida, regDir = REG) {
  const escopo = lerJ(path.join(regDir, "escopo.json"));
  const atuais = fs.readdirSync(path.join(regDir, "agentes")).filter((f) => f.endsWith(".json")).map((f) => lerJ(path.join(regDir, "agentes", f)));
  if (atuais.some((a) => a.id === saida.cadastro.id)) return [`${saida.cadastro.id} já existe no registro`];
  return [...R.validarAgente(saida.cadastro, escopo, `${saida.cadastro.id}.json`), ...R.validarConjunto([...atuais, saida.cadastro])];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
  const s = gerar({ dev: arg("dev"), papel: arg("papel"), em: arg("em") }), erros = conferir(s);
  const dir = arg("saida");
  if (dir) { fs.mkdirSync(dir, { recursive: true }); for (const [k, v] of Object.entries(s)) if (v) fs.writeFileSync(path.join(dir, `${k}.json`), JSON.stringify(v, null, 1) + "\n"); }
  else process.stdout.write(JSON.stringify(s, null, 1) + "\n");
  console.error(erros.length ? `modelo INVÁLIDO:\n- ${erros.join("\n- ")}` : `modelo ${s.cadastro.id} (${s.cadastro.papel}) confere com as regras do registro`);
  process.exit(erros.length ? 1 : 0);
}
