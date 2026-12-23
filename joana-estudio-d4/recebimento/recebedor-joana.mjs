// D4 · Demanda nº 20 · v5.2 — RECEBEDOR da caixa do Estúdio (contrato estudio_joana.recebimento/1), para o recebimento automático da
// Joana (D1). Peça de integração: o D1 chama `rodada()` no ritmo dele (agenda, disparador, laço) e decide o que fazer com cada item
// pela função `decidir` (a Joana/IA). Nada aqui emite ordem, aciona agente, chama o Motor ou publica.
//
// O que este módulo garante, junto com o banco:
//  1. reentrega não duplica resposta: responde com `responde_a` = evento e o idem DO ITEM (o banco devolve a 1ª resposta se já houver);
//  2. contexto: cada item traz o pedido e as últimas falas da conversa (o histórico fica no banco, só de inserção);
//  3. situação: `situacao()` = pendentes / recebidas / respondidas / tratadas;
//  4. queda de conexão: nada depende de cursor local; o que não foi concluído volta quando a reserva vence; falha de rede é repetida com
//     espera crescente e, se persistir, a rodada para SEM marcar nada (o item volta na próxima);
//  5. um pedido não vira duas tarefas: o encaminhamento passa pela reserva do banco (pela ferramenta estudio_encaminhar do MCP);
//  6. tempos: `tempos()` (chegada → entrega → confirmação → resposta).
//  v5.3: CONFIRMAÇÃO TÉCNICA de recebimento ("recebemos sua mensagem") antes de decidir, separada da resposta definitiva da Joana:
//     uma por mensagem (o banco devolve a mesma na reentrega); não conta como resposta nem muda a situação (`confirmar: false` desliga).
//  v5.4: RECUPERAÇÃO (`recuperar: { limite_min: 30, max_recuperacoes: 3 }`, desligada por padrão): a mensagem entregue e sem resposta
//     nem tratamento volta à frente da caixa (mesmo idem de resposta: nada duplica); a que passou do máximo sai em resumo.escalar.
//
// rpc(op, p) = a porta public.estudio_joana com o service_role, no servidor do D1. `loginMcp` = uuid do login da Joana (papel 'joana').

export const CONTRATO_RECEBIMENTO = "estudio_joana.recebimento/1";
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** repete só FALHA DE REDE (exceção); resposta do banco com status (mesmo 4xx/5xx) não é repetida aqui */
export function comRepeticao(rpc, { tentativas = 4, base_ms = 250 } = {}) {
  return async (op, p) => {
    let erro;
    for (let i = 0; i < tentativas; i++) {
      try { return await rpc(op, p); } catch (e) { erro = e; if (i < tentativas - 1) await espera(base_ms * 2 ** i); }
    }
    throw erro;
  };
}

export function criarRecebedor({ rpc, loginMcp, consumidor = "d1-recebimento", limite = 10, reserva_s = 300, decidir, confirmar = true, recuperar = null, tentativas = 4, base_ms = 250, registrar = () => {} }) {
  if (typeof rpc !== "function" || typeof decidir !== "function") throw new Error("rpc e decidir são obrigatórios");
  if (!/^[0-9a-f-]{36}$/.test(String(loginMcp || ""))) throw new Error("loginMcp (uuid do login da Joana) obrigatório");
  const chamar = comRepeticao(rpc, { tentativas, base_ms });
  const banco = async (op, p) => {
    const r = await chamar(op, { login_mcp: loginMcp, ...p });
    if (!r || typeof r.status !== "number") throw new Error("resposta ilegível do banco em " + op);
    return r;
  };

  /** uma rodada: pega os próximos itens, decide cada um e grava a resposta/tratamento. Devolve o resumo da rodada. */
  async function rodada() {
    const resumo = { entregues: 0, confirmadas: 0, recuperadas: 0, escalar: [], respondidas: 0, ja_respondidas: 0, tratadas: 0, adiadas: 0, falhas: [] };
    if (recuperar) {
      // v5.4 · item 5: antes de pegar a caixa, a mensagem ENTREGUE e esquecida (sem resposta nem tratamento há mais de limite_min) volta à
      // frente; a que passou de max_recuperacoes sai em resumo.escalar para a Joana/Renato. Falha aqui não impede a rodada.
      try {
        const r = await banco("recebimento_recuperar", { limite_min: recuperar.limite_min ?? 30, max_recuperacoes: recuperar.max_recuperacoes ?? 3 });
        if (r.status === 200) { resumo.recuperadas = r.recuperadas; resumo.escalar = r.itens.filter((i) => i.escalar).map((i) => ({ evento: i.evento, protocolo: i.protocolo, motivo: i.motivo })); }
        else resumo.falhas.push({ etapa: "recuperar", status: r.status, erro: r.erro });
      } catch (e) { resumo.falhas.push({ etapa: "recuperar", erro: String(e?.message || e) }); }
    }
    let caixa;
    try { caixa = await banco("recebimento_proximos", { consumidor, limite, reserva_s }); }
    catch (e) { resumo.falhas.push({ etapa: "caixa", erro: String(e?.message || e) }); return resumo; }   // queda: nada foi marcado
    if (caixa.status !== 200) { resumo.falhas.push({ etapa: "caixa", status: caixa.status, erro: caixa.erro }); return resumo; }
    if (caixa.contrato !== CONTRATO_RECEBIMENTO) { resumo.falhas.push({ etapa: "caixa", erro: "banco fora do contrato " + CONTRATO_RECEBIMENTO }); return resumo; }
    for (const item of caixa.itens) {
      resumo.entregues++;
      if (confirmar && item.exige === "resposta" && !item.confirmado_em) {
        // v5.3: a confirmação técnica sai antes da decisão; se falhar, a decisão segue e a confirmação volta na reentrega
        try { const c = await banco("recebimento_confirmar", { evento: item.evento }); if (c.status === 201) resumo.confirmadas++;
          else if (c.status !== 200) resumo.falhas.push({ etapa: "confirmar", evento: item.evento, status: c.status }); }
        catch (e) { resumo.falhas.push({ etapa: "confirmar", evento: item.evento, erro: String(e?.message || e) }); }
      }
      try {
        const d = await decidir(item);   // { responder: "texto" } | { tratar: "motivo", tarefa? } | null (deixa a reserva vencer)
        if (!d) { resumo.adiadas++; continue; }
        if (typeof d.responder === "string") {
          if (item.exige !== "resposta") throw new Error("item " + item.evento + " é aviso: use tratar");
          const r = await banco("responder", { protocolo: item.protocolo, texto: d.responder, responde_a: item.evento, idem: item.idem_resposta });
          if (r.status === 201) resumo.respondidas++;
          else if (r.status === 200 && r.ja_existia) resumo.ja_respondidas++;
          else throw new Error(`responder ${r.status}: ${r.erro || ""}`);
        } else if (typeof d.tratar === "string") {
          const r = await banco("recebimento_tratar", { evento: item.evento, motivo: d.tratar, consumidor, ...(d.tarefa ? { tarefa: d.tarefa } : {}) });
          if (r.status === 201 || (r.status === 200 && r.ja_tratada)) resumo.tratadas++;
          else throw new Error(`tratar ${r.status}: ${r.erro || ""}`);
        } else throw new Error("decisão desconhecida");
        registrar({ evento: item.evento, protocolo: item.protocolo, reentrega: item.reentrega, decisao: Object.keys(d)[0] });
      } catch (e) {
        // falha num item não derruba a rodada; o item volta quando a reserva vencer (ou na próxima rodada deste mesmo recebedor)
        resumo.falhas.push({ etapa: "item", evento: item.evento, erro: String(e?.message || e) });
      }
    }
    return resumo;
  }
  return {
    rodada,
    consumidor,
    situacao: (protocolo) => banco("recebimento_situacao", protocolo ? { protocolo } : {}),
    tempos: (filtro = {}) => banco("recebimento_tempos", filtro),
  };
}
