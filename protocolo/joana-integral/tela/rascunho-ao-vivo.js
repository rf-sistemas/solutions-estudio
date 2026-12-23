// Joana integral · texto da Joana aparecendo na tela enquanto ela escreve (D1, 21/12/2026). PROPOSTA para o painel do Estúdio
// (paineis/estudio-joana.js é da área do D6/D7: este módulo não o altera; o encaixe é uma chamada, mostrada no fim).
// Usa o Supabase Realtime (postgres_changes) na tabela joana_memoria.rascunhos; a RLS só entrega a linha a quem abriu o pedido.
// Quando chega a linha final, a resposta oficial já está na cadeia do estudio_joana: o painel recarrega a conversa como hoje.
export function acompanharJoana(supabase, protocolo, { aoEscrever, aoTerminar, aoErro }) {
  const canal = supabase.channel("joana-" + protocolo)
    .on("postgres_changes", { event: "*", schema: "joana_memoria", table: "rascunhos", filter: "protocolo=eq." + protocolo }, ({ new: r }) => {
      if (!r) return;
      if (r.erro) return aoErro?.(r.erro, r);
      if (r.final) return aoTerminar?.(r);
      aoEscrever?.(r.texto, r);   // texto vazio = "Joana escrevendo…"
    })
    .subscribe();
  return () => supabase.removeChannel(canal);
}
/* Encaixe sugerido no painel (sem mudar o intervalo de 20 s, que continua como rede de segurança):
   const parar = acompanharJoana(sb, protocoloAberto, {
     aoEscrever: (t) => mostrarBalaoProvisorio(t || "Joana escrevendo…"),
     aoTerminar: () => { apagarBalaoProvisorio(); recarregarConversa(); },
     aoErro: (e) => mostrarAviso("A Joana não conseguiu responder agora: " + e) });
   // ao trocar de pedido ou sair: parar(); */
