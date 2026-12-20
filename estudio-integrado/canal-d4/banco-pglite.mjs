// D8 · Demanda nº 20 · integração do canal da Joana — o banco v4 do D4 dentro do navegador, para a prévia navegável (sem servidor).
// PGlite (@electric-sql/pglite 0.6.3, Postgres 17 compilado para WebAssembly) carrega o MESMO SQL do laboratório: a cadeia oficial
// do supabase/ORDEM.txt + d4_joana_estudio.sql do D4 @9835cf8 + cadastro fictício, exportados do Postgres 16 descartável por
// bin/banco-laboratorio.sh (banco-v4-previa.sql). Não é dublê: as operações estudio_joana, pts_hml_joana e pts_central rodam como no
// laboratório (teste de equivalência em teste/canal-d4.test.mjs). Descartável: fica só neste navegador (IndexedDB) e "Zerar" apaga.
export async function abrirBanco({ PGlite, pgcrypto, sqlInicial, dataDir }) {
  const db = await PGlite.create({ ...(dataDir ? { dataDir } : {}), extensions: { pgcrypto } });
  const tem = (await db.query("select to_regprocedure('public.estudio_joana(text,jsonb)') is not null as ok")).rows[0].ok;
  if (!tem && (await db.query("select to_regnamespace('auth') is not null as ok")).rows[0].ok) {
    // gravação anterior interrompida (aba fechada no meio da carga): o laboratório é descartável — quem chamou apaga e abre de novo
    await db.close(); const e = new Error("banco do laboratório incompleto neste navegador"); e.parcial = true; throw e;
  }
  if (!tem) {
    await db.exec(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $$;`);
    await db.exec(await sqlInicial());
    if (typeof db.syncToFs === "function") await db.syncToFs();   // grava já no IndexedDB (não espera a próxima consulta)
  }
  const sql = async (q, p) => (await db.query(q, p)).rows;
  const rpc = async (op, p = {}) => (await db.query("select public.estudio_joana($1, $2::jsonb) as r", [op, JSON.stringify(p)])).rows[0].r;
  return { db, sql, rpc, novo: !tem, fechar: () => db.close() };
}
