// D4 · Demanda nº 20 · 2ª missão — ferramentas OPCIONAIS da Joana para o canal do Estúdio (proposta; NÃO ligadas).
// Alvo: MCP candidata v16 do D1 (e68da73, ramo claude/d1-v16-candidata) — patch em integracao-mcp-v16.patch (A-12 do D5).
// O ciclo funciona SEM elas (demandas, comentar_demanda, pts_criar_tarefa com `demanda` + protocolo na descrição, ordem_emitir).
// Elas resolvem limitações reais desse caminho:
//   1. estudio_caixa: a Joana não tem caixa do Estúdio; aqui vem só o que é novo, com cursor (e os avisos de vínculo recusado);
//   2. estudio_responder: comentar_demanda não é idempotente; aqui a mesma resposta repetida pelo ChatGPT não duplica;
//   3. estudio_pedido: a conversa e os retornos do Maestro (andamento, entrega, impedimento, correção) numa linha do tempo só;
//   4. estudio_encaminhar (A-1): cria a tarefa PTS JÁ com o protocolo na descrição e liga ao pedido de forma explícita; repetir a
//      chamada não cria segunda tarefa (só com nova=true);
//   5. estudio_anexo (item 7): metadados de anexos, imagens marcadas (D6) e áudios; a imagem vem como imagem (se a ligação bruta for
//      dada), conferida pelo SHA-256; do áudio vem só a TRANSCRIÇÃO feita no navegador (nenhuma transcrição paga, nenhum Motor).
// v5 (etapa 8): estudio_encaminhar passa pela GUARDA DO MAESTRO quando o pedido é de uma demanda visual (DV-…): sem aprovação registrada
// no servidor (C-2) = 428, aprovação de outro conteúdo ou revogada = 409 — conferido ANTES de criar a tarefa e de novo, sob trava, no vincular.
// v5.1 (CV-2): responder e encaminhar levam o login do MCP; o BANCO confere que é o login PRÓPRIO da Joana (mcp_acessos.papel = 'joana').
// Nenhuma destas ferramentas emite ordem, aciona agente, chama o Motor, autoriza o Motor ou publica.

type Reg = (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Z = any;
export type RpcEstudio = (op: string, p: Record<string, unknown>) => Promise<any>;
export type Conteudo = { content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>; isError?: boolean };
export type Opcoes = {
  /** pts_hml_joana('criar') — o MESMO caminho do pts_criar_tarefa */
  criarTarefa?: (p: Record<string, unknown>) => Promise<any>;
  /** baixa do Storage privado (bucket estudio-joana) o arquivo em `caminho` (projeto/sha256) */
  lerAnexo?: (caminho: string) => Promise<Uint8Array>;
  /** registro que devolve conteúdo MCP cru (imagem); sem ele, estudio_anexo devolve só metadados */
  regBruto?: (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<Conteudo>) => void;
  /** v5.1 · CV-2: o id (uuid) do login do MCP desta sessão. O banco só deixa responder/encaminhar como coordenação o login de papel
   *  'joana' em mcp_acessos; sem ele (ou com o login do Renato) = 403, nada é gravado e nenhuma tarefa é criada. */
  loginMcp?: string;
};

export const RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const RE_SHA = /^[0-9a-f]{64}$/;
const IMAGEM_MAX = 4 * 1024 * 1024, TEXTO_MAX = 200_000;
const confere = (r: any) => { if (!r || typeof r.status !== "number") throw new Error("registro do Estúdio ilegível"); if (r.status >= 400) throw new Error(String(r.erro || "recusado")); const { status: _s, ...x } = r; return x; };
const hexa = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource)));
const base64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

/** idem padrão = SHA-256 de protocolo + texto: a MESMA resposta repetida pelo ChatGPT nunca entra duas vezes */
export async function idemPadrao(protocolo: string, texto: string): Promise<string> {
  return "jna-" + (await sha256(new TextEncoder().encode("jna:" + protocolo + "\n" + texto.trim()))).slice(0, 24);
}

export function ferramentasJoanaEstudio(reg: Reg, z: Z, rpc: RpcEstudio, op: Opcoes = {}) {
  const login = op.loginMcp ? { login_mcp: op.loginMcp } : {};
  reg("estudio_caixa", "Caixa da Joana para o Solutions Estúdio: pedidos novos feitos na tela do Estúdio, mensagens e pedidos de correção dos solicitantes, impedimentos do Maestro e avisos de tarefa NÃO ligada, desde um cursor. Use 'desde' com o 'agora' da consulta anterior. Só leitura.",
    { desde: z.number().int().min(0).optional().describe("cursor 'agora' da consulta anterior; vazio = tudo") },
    async ({ desde }) => confere(await rpc("caixa_joana", { desde: desde ?? 0 })));

  reg("estudio_pedido", "Um pedido do Estúdio pelo protocolo (DEM-AAAAMMDD-XXXXXXXX): conversa com o solicitante, anexos (com transcrição de áudio), tarefas PTS ligadas e retornos do Maestro (andamento, entrega, impedimento, correção). Só leitura.",
    { protocolo: z.string().regex(RE_PROT), desde: z.number().int().min(0).optional() },
    async ({ protocolo, desde }) => confere(await rpc("conversa", { protocolo, leitor: "joana", ...(desde ? { desde } : {}) })));

  reg("estudio_responder", "Responde ao solicitante de um pedido do Estúdio (aparece na conversa dele). Não muda a demanda, não emite ordem e não chama o Motor. Para encaminhar ao Maestro use estudio_encaminhar.",
    { protocolo: z.string().regex(RE_PROT), texto: z.string().min(3).max(4000),
      idem: z.string().regex(/^jna-[0-9a-f]{24}$/).optional().describe("vazio = derivado do texto (a mesma resposta repetida não duplica)") },
    async (a) => confere(await rpc("responder", { ...login, protocolo: a.protocolo, texto: a.texto, idem: a.idem || await idemPadrao(a.protocolo, a.texto) })), true);

  if (op.criarTarefa) {
    const criar = op.criarTarefa;
    reg("estudio_encaminhar", "Encaminha um pedido do Estúdio ao Maestro: cria a tarefa PTS (como pts_criar_tarefa) já com o protocolo na descrição e a liga ao pedido; o solicitante passa a ver andamento, entrega, impedimento e correção. Repetir a chamada NÃO cria outra tarefa (use nova=true só para uma segunda tarefa de propósito). Depois emita a ordem com ordem_emitir. Só projetos teste, sol e iap.",
      { protocolo: z.string().regex(RE_PROT), titulo: z.string().min(5).max(200), descricao: z.string().max(3500).optional(),
        executor: z.enum(["dev1-claude", "motor-solutions", "ia-propria", "desenvolvedor-2"]), revisor: z.enum(["ia-propria", "revisor-auto", "desenvolvedor-3", "motor-solutions", "auditoria"]),
        tipo: z.enum(["desenvolvimento", "revisao", "auditoria", "teste", "infraestrutura", "analise", "classificacao", "resumo", "conteudo", "design", "outro"]).optional(),
        nivel: z.number().int().min(1).max(5).optional(), risco: z.enum(["baixo", "medio", "alto", "critico"]).optional(),
        nova: z.boolean().optional().describe("true = cria outra tarefa mesmo já havendo uma ligada"),
        hash_conteudo: z.string().regex(/^sha256:[0-9a-f]{64}$/).optional().describe("demanda visual (DV-…): o hash do conteúdo aprovado, que está no pedido ('Conteúdo: sha256:…'); a guarda do Maestro confere com o C-2") },
      async (a) => {
        const c = confere(await rpc("conversa", { protocolo: a.protocolo, leitor: "joana" }));
        if (Array.isArray(c.tarefas) && c.tarefas.length > 0 && a.nova !== true) return { ja_encaminhado: true, protocolo: a.protocolo, tarefas: c.tarefas, situacao: c.situacao };
        if (!["teste", "sol", "iap"].includes(c.projeto)) throw new Error(`o pedido é do projeto ${c.projeto}; na homologação o PTS aceita só teste, sol e iap — registre como demanda e avise o solicitante`);
        // v5 · guarda do Maestro: demanda visual sem aprovação válida para ESTE conteúdo não vira tarefa (nada é criado no PTS)
        const g = confere(await rpc("guarda_maestro", { ...login, protocolo: a.protocolo, ...(a.hash_conteudo ? { hash_conteudo: a.hash_conteudo } : {}) }));
        if (g.ok !== true) throw new Error("Maestro recusou: " + String(g.erro || g.resultado || "sem aprovação"));
        const descricao = `Pedido do Solutions Estúdio ${a.protocolo} (demanda nº ${c.demanda}).` + (a.descricao ? "\n\n" + a.descricao : "");
        const t: any = await criar({ titulo: a.titulo, descricao, executor: a.executor, revisor: a.revisor, projeto: c.projeto, demanda: c.demanda,
          ...(a.tipo ? { tipo: a.tipo } : {}), ...(a.nivel ? { nivel: a.nivel } : {}), ...(a.risco ? { risco: a.risco } : {}) });
        if (!t || !t.tarefa) throw new Error("o PTS não devolveu a tarefa: " + JSON.stringify(t));
        const v = confere(await rpc("vincular", { ...login, protocolo: a.protocolo, tarefa: t.tarefa, ...(a.hash_conteudo ? { hash_conteudo: a.hash_conteudo } : {}) }));
        return { protocolo: a.protocolo, tarefa: t.tarefa, situacao: v.situacao, proximo: "emitir a ordem com ordem_emitir (tarefa " + t.tarefa + ")" };
      }, true);
  }

  const anexo = async (a: { protocolo: string; sha256: string }) => confere(await rpc("anexo", { protocolo: a.protocolo, sha256: a.sha256, leitor: "joana" }));
  const desc = "Um anexo de um pedido do Estúdio (protocolo + sha256, vistos em estudio_pedido): imagem (inclusive imagem marcada no D6, com o hash da original), PDF, texto ou áudio. Áudio: só a transcrição feita no navegador do solicitante — nada de transcrição paga. Só leitura.";
  const esquema = { protocolo: z.string().regex(RE_PROT), sha256: z.string().regex(RE_SHA) };
  if (op.regBruto && op.lerAnexo) {
    const ler = op.lerAnexo;
    op.regBruto("estudio_anexo", desc, esquema, async (a) => {
      const m = await anexo(a);
      const meta: Conteudo["content"][number] = { type: "text", text: JSON.stringify(m) };
      if (m.tipo.startsWith("image/") && m.tamanho <= IMAGEM_MAX) {
        const b = await ler(m.caminho);
        if (await sha256(b) !== m.sha256) return { content: [{ type: "text", text: "Arquivo no Storage não confere com o SHA-256 registrado; não exibido." }], isError: true };
        return { content: [meta, { type: "image", data: base64(b), mimeType: m.tipo }] };
      }
      if (m.tipo === "text/plain" && m.tamanho <= TEXTO_MAX) {
        const b = await ler(m.caminho);
        if (await sha256(b) !== m.sha256) return { content: [{ type: "text", text: "Arquivo no Storage não confere com o SHA-256 registrado; não exibido." }], isError: true };
        return { content: [meta, { type: "text", text: new TextDecoder().decode(b) }] };
      }
      return { content: [meta] };
    });
  } else {
    reg("estudio_anexo", desc, esquema, anexo);
  }
}
