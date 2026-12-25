// (anexado por limites-v31.sh à bancada do D8, c87b5ba, só lida.) A Edge v31 roda em Deno; o que ELA registra vai para o mcp_log do banco, onde a vigia mede e os alertas do D8 avisam.
const passar = () => { for (const x of log.splice(0)) b.run(`insert into public.mcp_log (user_id, ferramenta, quando, ok) values ('${x.user_id}', '${x.ferramenta}', '${x.quando}', ${x.ok})`); };
const poe = (n, f) => b.run(`insert into public.mcp_log (user_id, ferramenta, quando, ok) select '${JOANA}', '${f}', now(), true from generate_series(1, ${n})`), con = () => l.joana().filter((x) => /Conector/.test(x.data.titulo)).length, sit = () => JSON.parse(b.run("select pts_hml.d7_situacao()->'conector'"));
const numeros = () => b.run(`insert into pts_hml.config (chave, valor) values ('d7_orcamento_conector', '${REF}')`);

caso("IV-21 Edge v31 com MCP_ORCAMENTO: a vigia percebe pelo registro da própria Edge; 28 leituras e 26 escritas não alarmam ninguém; 65 escritas alarmam uma vez e a folga encerra", async () => {
  await montar(600); numeros(); for (let i = 0; i < 28; i++) { await pedir("tools/list", {}, { porta: LIGADA }); await usar("central_avisos", {}, { porta: LIGADA }); } eq(log.filter((x) => x.ferramenta === "_conexao").length, 28); eq(log.filter((x) => x.ferramenta === "central_avisos").length, 28); passar(); poe(26, "ordem_emitir"); await rodar(); await rodar();
  eq(sit().modo, "separado"); eq(sit().limites[0].usadas, 28); eq(con(), 0); conta("IV-21", sit().limites); poe(39, "ordem_emitir"); await rodar(); await rodar(); eq(con(), 1); eq(l.joana().filter((x) => /Alerta da vigia/.test(x.data.titulo)).length, 0); b.run("truncate public.mcp_log"); await rodar(); eq(b.run("select motivo from vigia_d8.episodios where assunto = 'conector'"), "uso voltou ao normal"); semRepetir(); });

caso("IV-22 Edge v31 sem MCP_ORCAMENTO, com os números já cadastrados na vigia: vale o limite único de 60, e o alerta sai na hora certa", async () => {
  await montar(600); numeros(); for (let i = 0; i < 28; i++) { await pedir("tools/list"); await usar("central_avisos"); } eq(log.filter((x) => x.ferramenta === "_conexao").length, 0); passar(); poe(13, "ordem_emitir"); await rodar(); eq(sit().modo, "unico"); eq(con(), 0); poe(1, "ordem_emitir"); await rodar(); await rodar(); eq(con(), 1); semRepetir(); });

caso("IV-23 ordem da v31 que vence sem ser recebida: um aviso à Joana e um ao tablet, uma vez cada; nenhum impedimento em dobro", async () => {
  await montar(20); const r = await emitida(); await ate(240); const e = dado(r.codigo).estado, g = () => l.joana().filter((x) => /Alerta da vigia/.test(x.data.titulo) && !x.data.lembrete).length, t = l.tablet().filter((x) => /Alerta da vigia/.test(x.titulo ?? x.data?.titulo)).length, i = new Set(dev("impedimento").map((x) => x.data.ordem)).size; conta("IV-23", { estado: e, joana: g(), tablet: t, impedimento: i });
  eq(g(), 1); eq(t, 1); eq(i, 0); const a = g(); await ate(60); eq(g(), a); semRepetir(); });
