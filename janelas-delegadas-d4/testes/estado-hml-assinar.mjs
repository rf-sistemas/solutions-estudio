// apoio de estado-hml.sh: a chave FICTÍCIA e uma delegação permanente assinada com ela, em SQL
const [a, c, o] = process.argv.slice(2), P = await import(a), D = await import(c);
if (o === "chave") process.stdout.write(JSON.stringify(P.CHAVE_TESTE));
else {
  const ord = D.montarOrdem({ agentes: { "dev1-claude": { janela: 6, dia: 24, horas: 12 }, "desenvolvedor-3": { janela: 2, dia: 6, horas: 12 } } }, { ordem_id: "ORD-20261225-AAAA1111" });
  const p = { origem: "painel", humano: "renato.couto", ord, assinatura: P.assinarPasskey(D.canonico(ord)) };
  process.stdout.write(`select public.joana_janelas('delegar', $j$${JSON.stringify(p)}$j$)->>'status';\n`);
}
