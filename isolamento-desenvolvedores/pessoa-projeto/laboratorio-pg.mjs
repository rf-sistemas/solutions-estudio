#!/usr/bin/env node
// Laboratório PG16 do isolamento por pessoa e por projeto (DEV102, entrega 5, itens 5 e 6, D7).
// Sobe um cluster PostgreSQL 16 DESCARTÁVEL num diretório temporário (só socket local, sem rede), aplica esquema.sql e
// semente-lab.sql, e roda os cenários como o Supabase roda: papel "authenticated" e request.jwt.claims por pessoa.
// Depois aplica cada MUTAÇÃO (um defeito de propósito) numa cópia do banco e exige que algum cenário falhe (contraprova).
// Nada sai da máquina: sem HML, sem Supabase, sem conta, sem credencial.
//   node laboratorio-pg.mjs [--saida <arquivo>] [--sem-mutacoes]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ESQUEMA = path.join(AQUI, "esquema.sql"), SEMENTE = path.join(AQUI, "semente-lab.sql");

export function binPg() {
  for (const d of [process.env.PG_BIN, "/usr/lib/postgresql/16/bin"].filter(Boolean)) if (fs.existsSync(path.join(d, "initdb"))) return d;
  return null;
}
const ehRoot = () => typeof process.getuid === "function" && process.getuid() === 0;

/** Sobe o cluster. Como root, initdb/postgres rodam como o usuário postgres (exigência do PostgreSQL). */
export function subir() {
  const bin = binPg(); if (!bin) throw new Error("PostgreSQL 16 não encontrado (defina PG_BIN)");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "lab-pg-")), dados = path.join(raiz, "dados"), sock = path.join(raiz, "sock");
  fs.mkdirSync(sock); fs.chmodSync(raiz, 0o755);
  const como = (cmd, args) => ehRoot() ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "pipe" }) : execFileSync(cmd, args, { stdio: "pipe" });
  if (ehRoot()) execFileSync("chown", ["-R", "postgres", raiz]);
  como(path.join(bin, "initdb"), ["-D", dados, "-U", "postgres", "--auth=trust", "-E", "UTF8", "--no-locale", "-c", "timezone=UTC"]);
  const porta = String(54000 + Math.floor(Math.random() * 900));
  como(path.join(bin, "pg_ctl"), ["-D", dados, "-w", "-l", path.join(raiz, "log.txt"), "-o", `-k ${sock} -c listen_addresses='' -p ${porta} -c fsync=off`, "start"]);
  const psql = (db, sql, { erroOk = false } = {}) => {
    const r = spawnSync(path.join(bin, "psql"), ["-X", "-q", "-h", sock, "-p", porta, "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: sql, encoding: "utf8" });
    if (r.status !== 0 && !erroOk) throw new Error(`psql (${db}): ${r.stderr}`);
    return r;
  };
  const parar = () => { try { como(path.join(bin, "pg_ctl"), ["-D", dados, "-m", "immediate", "stop"]); } catch {} fs.rmSync(raiz, { recursive: true, force: true }); };
  return { raiz, psql, parar };
}

// ---------- identidades (claims como o PostgREST entrega) ----------
const UID = { "dono-lab": "00000000-0000-4000-8000-000000000001", ana: "00000000-0000-4000-8000-0000000000a1", bruno: "00000000-0000-4000-8000-0000000000b1",
  carla: "00000000-0000-4000-8000-0000000000c1", diego: "00000000-0000-4000-8000-0000000000d1", eva: "00000000-0000-4000-8000-0000000000e1", "agente-lab-1": "00000000-0000-4000-8000-0000000000f1" };
const FUTURO = 4102444800, PASSADO = 1700000000; // 2100-01-01 e 2023-11-14
export const claims = (quem, { exp = FUTURO, role = "authenticated" } = {}) => JSON.stringify({ sub: UID[quem] || quem, role, exp, aud: "authenticated" });
const como = (quem, op) => `perform set_config('request.jwt.claims', '${claims(quem, op)}', true);`;

// ---------- cenários ----------
// corpo plpgsql que põe o resultado em r; erro vira "erro:<sqlstate>". Cada cenário roda numa transação desfeita no fim.
export const CENARIOS = [
  { n: "P01", desc: "Ana (desenvolvimento no agenda) vê as demandas do agenda", quem: "ana", corpo: "select count(*)::text into r from estudio.demandas where projeto = 'agenda';", esperado: "2" },
  { n: "P02", desc: "Ana não vê nenhuma demanda do estoque", quem: "ana", corpo: "select count(*)::text into r from estudio.demandas where projeto = 'estoque';", esperado: "0" },
  { n: "P03", desc: "Bruno (desenvolvimento no estoque) não vê nenhuma demanda do agenda", quem: "bruno", corpo: "select count(*)::text into r from estudio.demandas where projeto = 'agenda';", esperado: "0" },
  { n: "P04", desc: "Ana só enxerga o próprio projeto na lista de projetos", quem: "ana", corpo: "select string_agg(id, ',' order by id) into r from estudio.projetos;", esperado: "agenda" },
  { n: "P05", desc: "Ana tenta criar demanda no estoque", quem: "ana", corpo: "insert into estudio.demandas (projeto, autor, titulo) values ('estoque', 'ana', 'x'); r := 'ok';", esperado: "erro:42501" },
  { n: "P06", desc: "Ana tenta criar demanda no agenda em nome do Bruno", quem: "ana", corpo: "insert into estudio.demandas (projeto, autor, titulo) values ('agenda', 'bruno', 'x'); r := 'ok';", esperado: "erro:42501" },
  { n: "P07", desc: "Ana cria demanda no próprio projeto, em nome próprio", quem: "ana", corpo: "insert into estudio.demandas (projeto, autor, titulo) values ('agenda', 'ana', 'A3'); r := 'ok';", esperado: "ok" },
  { n: "P08", desc: "Ana tenta mover uma demanda do agenda para o estoque", quem: "ana", corpo: "update estudio.demandas set projeto = 'estoque' where id = 1; r := 'ok';", esperado: "erro:42501" },
  { n: "P09", desc: "Ana não lê conversa nenhuma do estoque", quem: "ana", corpo: "select count(*)::text into r from estudio.mensagens where projeto = 'estoque';", esperado: "0" },
  { n: "P10", desc: "Eva (leitura no agenda) vê só a mensagem compartilhada, não o rascunho privado da Ana", quem: "eva", corpo: "select count(*)::text into r from estudio.mensagens where projeto = 'agenda';", esperado: "1" },
  { n: "P11", desc: "Eva (só leitura) tenta criar demanda", quem: "eva", corpo: "insert into estudio.demandas (projeto, autor, titulo) values ('agenda', 'eva', 'x'); r := 'ok';", esperado: "erro:42501" },
  { n: "P12", desc: "Ana não lista arquivos do estoque", quem: "ana", corpo: "select count(*)::text into r from estudio.arquivos where caminho like 'projeto/estoque/%';", esperado: "0" },
  { n: "P13", desc: "Ana tenta gravar arquivo com caminho do estoque dentro do agenda", quem: "ana", corpo: "insert into estudio.arquivos (projeto, caminho, por) values ('agenda', 'projeto/estoque/intruso.txt', 'ana'); r := 'ok';", esperado: "erro:23514" },
  { n: "P14", desc: "Ana tenta se conceder papel no estoque pela função de conceder", quem: "ana", corpo: "perform estudio.conceder('ana', 'estoque', 'desenvolvimento'); r := 'ok';", esperado: "erro:42501" },
  { n: "P15", desc: "Ana tenta se incluir direto na tabela de membros", quem: "ana", corpo: "insert into estudio.projeto_membros (pessoa, projeto, papel, concedido_por) values ('ana', 'estoque', 'dono', 'ana'); r := 'ok';", esperado: "erro:42501" },
  { n: "P16", desc: "Ana (não é dona) tenta aprovar uma demanda do agenda", quem: "ana", corpo: `insert into estudio.aprovacoes (demanda, projeto, commit_sha, por) values (3, 'agenda', '${"a".repeat(40)}', 'ana'); r := 'ok';`, esperado: "erro:42501" },
  { n: "P17", desc: "o dono aprova a demanda da Ana (autor diferente)", quem: "dono-lab", corpo: `insert into estudio.aprovacoes (demanda, projeto, commit_sha, por) values (1, 'agenda', '${"b".repeat(40)}', 'dono-lab'); r := 'ok';`, esperado: "ok" },
  { n: "P18", desc: "o dono tenta aprovar a própria demanda (autoaprovação)", quem: "dono-lab", corpo: `insert into estudio.aprovacoes (demanda, projeto, commit_sha, por) values (3, 'agenda', '${"c".repeat(40)}', 'dono-lab'); r := 'ok';`, esperado: "erro:42501" },
  { n: "P19", desc: "token da Ana vencido: não vê nada", quem: "ana", op: { exp: PASSADO }, corpo: "select count(*)::text into r from estudio.demandas;", esperado: "0" },
  { n: "P20", desc: "sem token nenhum: não vê nada", quem: null, corpo: "select count(*)::text into r from estudio.demandas;", esperado: "0" },
  { n: "P21", desc: "Carla desligada (pessoa inativa) não vê o projeto em que era membro", quem: "carla", corpo: "select count(*)::text into r from estudio.demandas;", esperado: "0" },
  { n: "P22", desc: "Diego com participação vencida não vê o projeto", quem: "diego", corpo: "select count(*)::text into r from estudio.demandas;", esperado: "0" },
  { n: "P23", desc: "agente executor membro só do agenda não vê o estoque", quem: "agente-lab-1", corpo: "select count(*)::text into r from estudio.demandas where projeto = 'estoque';", esperado: "0" },
  { n: "P24", desc: "Ana tenta apagar o histórico de auditoria", quem: "ana", corpo: "delete from estudio.auditoria; r := 'ok';", esperado: "erro:42501" },
  { n: "P25", desc: "Ana não vê pessoas de outro projeto (Bruno)", quem: "ana", corpo: "select count(*)::text into r from estudio.pessoas where id = 'bruno';", esperado: "0" },
  { n: "P26", desc: "papel anon (sem login) não lê a tabela", quem: null, papel: "anon", corpo: "select count(*)::text into r from estudio.demandas;", esperado: "erro:42501" },
  { n: "P27", desc: "o dono concede leitura do agenda ao Bruno; a partir daí o Bruno vê o agenda (e só por concessão auditada)", quem: "dono-lab",
    corpo: `perform estudio.conceder('bruno', 'agenda', 'leitura'); ${como("bruno")} select count(*)::text into r from estudio.demandas where projeto = 'agenda';`, esperado: "2" },
  { n: "P28", desc: "cadeia de hash da auditoria íntegra depois de gravações de Ana, Bruno e do dono", quem: "ana", admin: true,
    corpo: `${como("ana")} insert into estudio.mensagens (projeto, pessoa, texto) values ('agenda', 'ana', 'm'); ${como("bruno")} insert into estudio.mensagens (projeto, pessoa, texto) values ('estoque', 'bruno', 'm');
            r := coalesce(estudio.conferir_auditoria()::text, 'integra');`, esperado: "integra" },
  { n: "P29", desc: "adulterar uma linha da auditoria (com acesso de administrador) é detectado pela conferência", quem: null, admin: true,
    corpo: "alter table estudio.auditoria disable trigger auditoria_so_cresce; update estudio.auditoria set pessoa = 'bruno' where seq = 2; r := coalesce(estudio.conferir_auditoria()::text, 'integra');", esperado: "2" },
];

export function sqlCenarios(cenarios = CENARIOS) {
  return cenarios.map((c) => `begin;
select set_config('request.jwt.claims', ${c.quem ? `'${claims(c.quem, c.op)}'` : "''"}, true);
${c.admin ? "" : `set local role ${c.papel || "authenticated"};`}
do $x$ declare r text; begin
  begin
    ${c.corpo}
  exception when others then r := 'erro:' || sqlstate;
  end;
  raise notice 'RES|${c.n}|%', coalesce(r, 'nulo');
end $x$;
rollback;`).join("\n");
}
export function rodarCenarios(psql, db, cenarios = CENARIOS) {
  const r = psql(db, sqlCenarios(cenarios), { erroOk: true });
  const obtidos = Object.fromEntries([...(r.stderr || "").matchAll(/RES\|(P\d+)\|(.*)/g)].map((m) => [m[1], m[2].trim()]));
  return cenarios.map((c) => ({ n: c.n, desc: c.desc, esperado: c.esperado, obtido: obtidos[c.n] ?? "sem resultado", confere: obtidos[c.n] === c.esperado }));
}

// ---------- mutações (contraprova): cada uma é um defeito plausível; algum cenário tem de pegá-la ----------
const def = (s) => s; // legibilidade
export const MUTACOES = [
  { n: "M01", desc: "RLS desligada nas demandas", sql: "alter table estudio.demandas no force row level security; alter table estudio.demandas disable row level security;" },
  { n: "M02", desc: "pode() sempre verdadeiro", sql: "create or replace function estudio.pode(p_projeto text, p_acao text) returns boolean language sql stable security definer set search_path = '' as $$ select true $$;" },
  { n: "M03", desc: "atual() sem conferir o vencimento do token", sql: def(`create or replace function estudio.atual() returns text language sql stable security definer set search_path = '' as $$
    with c as (select nullif(current_setting('request.jwt.claims', true), '')::jsonb as j)
    select p.id from estudio.pessoas p, c where c.j is not null and c.j->>'role' = 'authenticated' and p.ativo and p.auth_uid::text = c.j->>'sub' $$;`) },
  { n: "M04", desc: "atual() sem conferir se a pessoa está ativa", sql: def(`create or replace function estudio.atual() returns text language sql stable security definer set search_path = '' as $$
    with c as (select nullif(current_setting('request.jwt.claims', true), '')::jsonb as j)
    select p.id from estudio.pessoas p, c where c.j is not null and c.j->>'role' = 'authenticated'
      and (c.j->>'exp') ~ '^[0-9]+$' and to_timestamp((c.j->>'exp')::bigint) > now() and p.auth_uid::text = c.j->>'sub' $$;`) },
  { n: "M05", desc: "pode() sem conferir o prazo da participação", sql: def(`create or replace function estudio.pode(p_projeto text, p_acao text) returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from estudio.projeto_membros m join estudio.papeis_acoes a on a.papel = m.papel join estudio.projetos pr on pr.id = m.projeto
      where m.pessoa = estudio.atual() and m.projeto = p_projeto and a.acao = p_acao and pr.ativo) $$;`) },
  { n: "M06", desc: "aprovação sem a regra de autoaprovação", sql: "drop policy aprovacoes_criar on estudio.aprovacoes; create policy aprovacoes_criar on estudio.aprovacoes for insert to authenticated with check (por = estudio.atual() and estudio.pode(projeto, 'aprovar') and (estudio.demanda_de(demanda)).projeto = projeto);" },
  { n: "M07", desc: "criar demanda sem exigir autor = quem está logado", sql: "drop policy demandas_criar on estudio.demandas; create policy demandas_criar on estudio.demandas for insert to authenticated with check (estudio.pode(projeto, 'criar_demanda'));" },
  { n: "M08", desc: "editar demanda sem conferir o projeto de destino (with check aberto)", sql: "drop policy demandas_editar on estudio.demandas; create policy demandas_editar on estudio.demandas for update to authenticated using (estudio.pode(projeto, 'criar_demanda')) with check (true);" },
  { n: "M09", desc: "arquivo sem a trava do prefixo projeto/<id>/", sql: "alter table estudio.arquivos drop constraint arquivos_prefixo;" },
  { n: "M10", desc: "conceder() sem conferir quem pode gerir membros", sql: def(`create or replace function estudio.conceder(p_pessoa text, p_projeto text, p_papel text, p_expira timestamptz default null) returns void
    language plpgsql security definer set search_path = '' as $$ begin
      insert into estudio.projeto_membros (pessoa, projeto, papel, concedido_por, expira_em) values (p_pessoa, p_projeto, p_papel, coalesce(estudio.atual(), '?'), p_expira)
      on conflict (pessoa, projeto) do update set papel = excluded.papel; end $$;`) },
  { n: "M11", desc: "tabela de membros aberta para inclusão", sql: "grant insert on estudio.projeto_membros to authenticated; create policy membros_criar on estudio.projeto_membros for insert to authenticated with check (true);" },
  { n: "M12", desc: "auditoria apagável (sem a trava e com permissão)", sql: "drop trigger auditoria_so_cresce on estudio.auditoria; grant delete on estudio.auditoria to authenticated; create policy auditoria_apagar on estudio.auditoria for delete to authenticated using (true);" },
  { n: "M13", desc: "conversa privada visível para o projeto todo", sql: "drop policy mensagens_ver on estudio.mensagens; create policy mensagens_ver on estudio.mensagens for select to authenticated using (estudio.pode(projeto, 'ver'));" },
  { n: "M14", desc: "aprovar sem conferir o papel de dono", sql: "drop policy aprovacoes_criar on estudio.aprovacoes; create policy aprovacoes_criar on estudio.aprovacoes for insert to authenticated with check (por = estudio.atual() and estudio.pode(projeto, 'ver') and (estudio.demanda_de(demanda)).autor <> estudio.atual());" },
  { n: "M15", desc: "anon com leitura", sql: "grant usage on schema estudio to anon; grant select on estudio.demandas to anon; create policy demandas_anon on estudio.demandas for select to anon using (true);" },
  { n: "M16", desc: "pessoas visíveis para todos", sql: "drop policy pessoas_ver on estudio.pessoas; create policy pessoas_ver on estudio.pessoas for select to authenticated using (true);" },
  { n: "M17", desc: "gatilho da auditoria sem encadear a linha anterior", sql: def(`create or replace function estudio.registrar() returns trigger language plpgsql security definer set search_path = '' as $$
    declare agora timestamptz := clock_timestamp(); begin
      insert into estudio.auditoria (em, pessoa, acao, projeto, alvo, anterior, hash) values (agora, estudio.atual(), lower(tg_op), to_jsonb(new)->>'projeto', tg_table_name, repeat('0', 64),
        estudio.hash_auditoria(repeat('0', 64), agora, estudio.atual(), lower(tg_op), to_jsonb(new)->>'projeto', tg_table_name));
      return new; end $$;`) },
  { n: "M18", desc: "papel leitura com direito de criar demanda", sql: "insert into estudio.papeis_acoes values ('leitura', 'criar_demanda');" },
  { n: "M19", desc: "token sem papel authenticated aceito (qualquer role nas claims)", sql: def(`create or replace function estudio.atual() returns text language sql stable security definer set search_path = '' as $$
    with c as (select nullif(current_setting('request.jwt.claims', true), '')::jsonb as j)
    select p.id from estudio.pessoas p, c where c.j is not null
      and (c.j->>'exp') ~ '^[0-9]+$' and to_timestamp((c.j->>'exp')::bigint) > now() and p.ativo and p.auth_uid::text = c.j->>'sub' $$;`), cenarioExtra: true },
];
// P31: sem WHERE, o PostgreSQL não aplica a política de leitura à linha nova; só o WITH CHECK da edição segura a troca de projeto.
// (Com WHERE, como no P08, a política de leitura também barra: defesa dupla. A M08 só é pega aqui.)
CENARIOS.push({ n: "P31", desc: "Ana tenta mover TODAS as demandas que edita para o estoque (update sem filtro)", quem: "ana", corpo: "update estudio.demandas set projeto = 'estoque'; r := 'ok';", esperado: "erro:42501" });
// cenário que só a M19 exercita: claims com role diferente de authenticated (ex.: service_role forjado no cliente)
CENARIOS.push({ n: "P30", desc: "claims com papel diferente de authenticated não identificam ninguém", quem: "ana", op: { role: "service_role" }, corpo: "select count(*)::text into r from estudio.demandas;", esperado: "0" });

export function laboratorio({ mutacoes = true } = {}) {
  const pg = subir();
  try {
    pg.psql("postgres", "create role anon nologin; create role authenticated nologin; create database base;");
    pg.psql("base", fs.readFileSync(ESQUEMA, "utf8")); pg.psql("base", fs.readFileSync(SEMENTE, "utf8"));
    pg.psql("postgres", "create database t0 template base;");
    const casos = rodarCenarios(pg.psql, "t0");
    const muts = [];
    if (mutacoes) for (const m of MUTACOES) {
      const db = `m_${m.n.toLowerCase()}`;
      pg.psql("postgres", `create database ${db} template base;`); pg.psql(db, m.sql);
      const r = rodarCenarios(pg.psql, db), pegos = r.filter((x) => !x.confere).map((x) => x.n);
      muts.push({ n: m.n, desc: m.desc, pega: pegos, morta: pegos.length > 0 });
    }
    const versao = pg.psql("postgres", "\\pset format unaligned\n\\pset tuples_only on\nselect version();").stdout.trim();
    return { casos, mutacoes: muts, versao };
  } finally { pg.parar(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { casos, mutacoes, versao } = laboratorio({ mutacoes: !process.argv.includes("--sem-mutacoes") });
  const L = ["LABORATÓRIO PG16 PESSOA × PROJETO (local, descartável) — DEV102 entrega 5, itens 5 e 6", `servidor: ${versao}`, "",
    "| # | Cenário | Esperado | Obtido | Confere |", "|---|---|---|---|---|", ...casos.map((c) => `| ${c.n} | ${c.desc} | ${c.esperado} | ${c.obtido} | ${c.confere ? "sim" : "NÃO"} |`), "",
    `cenários: ${casos.filter((c) => c.confere).length}/${casos.length} conferem`];
  if (mutacoes.length) L.push("", "| Mutação | Defeito | Pega pelos cenários | Morta |", "|---|---|---|---|", ...mutacoes.map((m) => `| ${m.n} | ${m.desc} | ${m.pega.join(", ") || "—"} | ${m.morta ? "sim" : "NÃO"} |`), "", `mutações: ${mutacoes.filter((m) => m.morta).length}/${mutacoes.length} mortas`);
  const txt = L.join("\n") + "\n", i = process.argv.indexOf("--saida");
  if (i > 0) fs.writeFileSync(process.argv[i + 1], txt); else process.stdout.write(txt);
  process.exit(casos.every((c) => c.confere) && mutacoes.every((m) => m.morta) ? 0 : 1);
}
