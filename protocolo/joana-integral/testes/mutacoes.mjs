// Mutações: cada uma quebra UMA proteção; os testes JI-1..JI-9 têm de falhar. Restaura os arquivos no fim. Uso: node testes/mutacoes.mjs
import fs from "node:fs"; import { spawnSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SQL = path.join(RAIZ, "sql/joana_integral_v1.sql"), NUC = path.join(RAIZ, "funcao/nucleo.mjs");
const M = [
  ["MJ-1 gatilho ignora a chave desligada", SQL, "if coalesce((cfg('ligada') #>> '{}')::boolean, false) is not true then return null; end if;", ""],
  ["MJ-2 gatilho dispara para a resposta da Joana", SQL, "or new.autor <> 'solicitante' then return null", "and false then return null"],
  ["MJ-3 operação de serviço aberta a qualquer login", SQL, "and not _servico() then return", "and false then return"],
  ["MJ-4 operação do Renato aberta a qualquer login", SQL, "if not _renato() then return jsonb_build_object('status', 403, 'erro', 'só o Renato'); end if;", ""],
  ["MJ-5 memória pendente entra no contexto", SQL, "from estado s where s.situacao = 'ativa'", "from estado s where s.situacao in ('ativa', 'pendente')"],
  ["MJ-6 contexto ignora escopo de projeto", SQL, "s.escopo in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo)", "true"],
  ["MJ-7 rascunho final volta a mudar", SQL, "where not rascunhos.final and", "where"],
  ["MJ-8 sem teto de gasto", NUC, "if (Number(ctx.gasto_hoje_usd) >= Number(ctx.teto_dia_usd)) {", "if (false) {"],
  ["MJ-9 falha do modelo vira resposta", NUC, 'else if (ev.type === "response.failed" || ev.type === "error") throw', 'else if (false) throw'],
  ["MJ-10 custo com modelo sem preço", SQL, "if preco is null then return jsonb_build_object('status', 422", "if false then return jsonb_build_object('status', 422"],
  ["MJ-11 a função de serviço volta a deixar passar o nulo (achado do JI-7)", SQL, "select coalesce(current_setting('request.jwt.claim.role', true) = 'service_role', false)", "select current_setting('request.jwt.claim.role', true) = 'service_role'"],
  ["MJ-12 a ferramenta propor_memoria vira item ativo", SQL, "return jsonb_build_object('status', 201, 'item', n, 'situacao', 'pendente');", "insert into decisoes (item, acao, por) values (n, 'aprovar', null); return jsonb_build_object('status', 201, 'item', n, 'situacao', 'pendente');"],
];
const orig = { [SQL]: fs.readFileSync(SQL, "utf8"), [NUC]: fs.readFileSync(NUC, "utf8") };
let pegas = 0;
try {
  for (const [nome, arq, de, para] of M) {
    if (!orig[arq].includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
    fs.writeFileSync(arq, orig[arq].replace(de, para));
    const r = spawnSync("node", ["--test", "--test-timeout=30000", "--test-name-pattern=JI-[1-9] ", "testes/joana-integral.test.mjs"], { cwd: RAIZ, encoding: "utf8", timeout: 120000 });
    const falhou = r.status !== 0; pegas += falhou;
    console.log(`${falhou ? "pega " : "VIVA "} ${nome}${falhou ? " ← " + ((r.stdout.match(/^not ok \d+ - (JI-\d+)/gm) || []).map((x) => x.replace(/^not ok \d+ - /, "")).join(", ")) : ""}`);
    fs.writeFileSync(arq, orig[arq]);
  }
} finally { for (const [a, t] of Object.entries(orig)) fs.writeFileSync(a, t); }
console.log(`# mutações pegas: ${pegas}/${M.length}`); process.exit(pegas === M.length ? 0 : 1);
