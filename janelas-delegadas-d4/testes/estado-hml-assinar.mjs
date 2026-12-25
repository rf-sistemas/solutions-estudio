// apoio de estado-hml.sh: a chave FICTÍCIA, uma delegação permanente e uma capacidade de 100 assinadas com ela, em SQL
const [a, c, o] = process.argv.slice(2), P = await import(a), D = await import(c);
if (o === "chave") process.stdout.write(JSON.stringify(P.CHAVE_TESTE));
else {
  const d = o.startsWith("delegar"), agentes = d ? { "dev1-claude": { janela: 6, dia: 24, horas: 12 }, "desenvolvedor-3": { janela: 2, dia: 6, horas: 12 }, ...(o === "delegar6" ? { "desenvolvedor-6": { janela: 4, dia: 6, horas: 6 } } : {}) } : { "dev1-claude": { janela: 50, dia: 100 }, "desenvolvedor-3": { janela: 20, dia: 50 } };
  const ord = d ? D.montarOrdem({ agentes }, { ordem_id: o === "delegar" ? "ORD-20261225-AAAA1111" : "ORD-20261225-AAAA3333", agora: Date.now() + (o === "delegar" ? 0 : 30e3) }) : D.montarCapacidade({ nivel: 100, agentes }, { ordem_id: "ORD-20261225-AAAA2222" });
  const p = { origem: "painel", humano: "renato.couto", ord, assinatura: P.assinarPasskey(D.canonico(ord)) };
  process.stdout.write(`select public.joana_janelas('${d ? "delegar" : o}', $j$${JSON.stringify(p)}$j$)->>'status';\n`);
}
