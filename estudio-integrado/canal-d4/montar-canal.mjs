// D8 · Demanda nº 20 · integração do canal da Joana — monta, para UMA pessoa, o caminho inteiro do D4 sobre o anfitrião autenticado:
//   tela do D8 → fila de saída → ponte-fila → adaptador sol.canal-joana/1 (D4) → cliente (D4) → chamar() → anfitrião (D8) → rota (D4) → banco v4
// Mesmo código no navegador (prévia) e no Node (laboratório). `chamar` aqui é o "fetch" do Estúdio: leva o token da sessão no cabeçalho
// Authorization e a origem do Estúdio; nunca põe a pessoa no corpo. `rede()` = false simula a internet caída (lança, como o fetch).
export function montarCanal({ d4, atender, token, origem, guarda, lerArquivo, aleatorio, rede = () => true, latencia = 0 }) {
  const { criarCliente, criarCanalJoanaD4 } = d4;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function chamar(metodo, caminho, corpo) {
    if (!rede()) throw new Error("sem internet");
    if (latencia) { await espera(latencia); if (!rede()) throw new Error("a conexão caiu durante o envio"); }
    const r = await atender({ metodo, url: caminho, corpo: corpo === undefined ? null : JSON.stringify(corpo),
      cabecalhos: { origin: origem, authorization: "Bearer " + token(), ...(corpo === undefined ? {} : { "content-type": "application/json" }) } });
    return { status: r.status, j: r.corpo };
  }
  const B64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const cliente = criarCliente({ chamar, guarda, aleatorio });
  const canal = criarCanalJoanaD4({ cliente, guarda, lerAnexo: async (sha) => { const b = await lerArquivo(sha); return b ? B64(b) : null; } });
  return { cliente, canal, chamar };
}
