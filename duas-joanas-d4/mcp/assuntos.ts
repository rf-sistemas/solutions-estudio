// D4 · VINCULO/2 no mcp-estudio: a Joana do ChatGPT registra e lê os assuntos que divide com a do Estúdio. Porta: public.joana_vinculo.
// Duas entradas para a mesma porta, como a memória já faz: 1) ferramentas próprias, quando o plugin for atualizado; 2) a marca [assunto] em propor_regra (gravar) e em arquitetura (ler), que o plugin guardado já alcança.
type Porta = (op: string, p: Record<string, unknown>) => Promise<any>;
type Reg = (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
const MARCA = /^\s*\[\s*assunto\s*(?::\s*(ASS-\d{8}-[0-9A-F]{6})\s*)?\]\s*(.*)$/is;

/** título "[assunto] Título" abre; "[assunto:ASS-…]" continua. No texto, cada linha DECISÃO:, PENDÊNCIA:, REGRA: e TAREFA: vira campo; ENCERRADO, REABERTO e OUTRO ASSUNTO, sozinhas na linha, são marcas; o resto é o resumo */
export function lerAssunto(a: { titulo?: string; texto?: string; projeto?: string }): Record<string, unknown> | null {
  const m = MARCA.exec(a.titulo ?? ""); if (!m) return null;
  const p = { decisoes: [] as string[], pendencias: [] as string[], regras: [] as string[], tarefas: [] as string[] }, resumo: string[] = []; let encerrar = false, reabrir = false, outro = false;
  for (const l of String(a.texto ?? "").split(/\r?\n/)) {
    const c = /^\s*(?:[-*•]\s*)?(DECIS[ÃA]O|PEND[ÊE]NCIA|REGRA|TAREFA)\s*:\s*(.+)$/i.exec(l), k = c?.[1].toUpperCase()[0];
    if (/^\s*ENCERRADO\.?\s*$/i.test(l)) encerrar = true; else if (/^\s*REABERTO\.?\s*$/i.test(l)) reabrir = true; else if (/^\s*OUTRO ASSUNTO\.?\s*$/i.test(l)) outro = true;
    else if (c && k === "T") p.tarefas.push(...(c[2].toUpperCase().match(/TSK-\d{8}-[0-9A-Z]{6}/g) ?? [c[2].trim()]));
    else if (c) (k === "D" ? p.decisoes : k === "P" ? p.pendencias : p.regras).push(c[2].trim()); else resumo.push(l);
  }
  const texto = resumo.join("\n").trim() || [...p.decisoes, ...p.pendencias, ...p.regras].join(" ") || (encerrar ? "Assunto encerrado." : reabrir ? "Assunto reaberto." : "");
  return { ...(m[1] ? { codigo: m[1].toUpperCase() } : { titulo: m[2].trim() }), ...(a.projeto ? { projeto: a.projeto } : {}), resumo: texto, ...p, encerrar, reabrir, outro_assunto: outro };
}
/** chave "[assunto]" lista os abertos; "[assunto] ASS-…" traz um inteiro */
export function chaveAssunto(chave?: string): Record<string, unknown> | null { const m = /^\s*\[\s*assuntos?\s*\]\s*(.*)$/is.exec(chave ?? ""); return m ? (m[1].trim() ? { codigo: m[1].trim() } : {}) : null; }
const usar = async (porta: Porta, op: string, p: Record<string, unknown>) => { const r = await porta(op, p); if (!r || (r.status ?? 200) >= 400) throw new Error((r?.erro || "recusado") + (op === "registrar" ? " (assunto não registrado)" : "")); const { status: _s, ...x } = r; return x; };
export const registrarAssunto = async (porta: Porta, p: Record<string, unknown>) => ({ rota: "ASSUNTO das duas Joanas: não é regra nem ordem", ...(await usar(porta, "registrar", p)) });
export const lerAssuntos = (porta: Porta, p: Record<string, unknown>) => usar(porta, "ler", p);

export const COMO_ASSUNTO = "REGISTRAR ASSUNTO, para a Joana do Estúdio continuar sem o Renato repetir: chame propor_regra com título [assunto] <título curto> (novo) ou [assunto:ASS-…] (continuar) e, no texto, o resumo do que foi conversado, " +
  "mais uma linha para cada DECISÃO: …, PENDÊNCIA: …, TAREFA: TSK-… e, só para o que vale para sempre, REGRA: … (vira proposta de memória, pendente do Renato). Linha ENCERRADO encerra e linha REABERTO reabre, só se o Renato mandou; sem elas a situação não muda. Escreva como decisão só o que o Renato disse: a Joana do Estúdio confirma com ele antes de agir. " +
  "Se a resposta vier com parecido, repita com o código indicado, ou com a linha OUTRO ASSUNTO. Se vier com novidades_do_estudio, leia antes de seguir. LER: arquitetura com chave [assunto] (abertos) ou [assunto] ASS-… (inteiro). O registro não autoriza ordem.";
export function registrarFerramentasAssunto(reg: Reg, z: any, porta: Porta) {
  const l = () => z.array(z.string().max(400)).max(10).optional();
  reg("assuntos", "Assuntos em andamento, os mesmos da Joana do Estúdio: o que cada ponta registrou, decisões, pendências e ordens abertas agora. Sem código, os abertos; com código, um inteiro. Só leitura, já autorizada.", { codigo: z.string().max(20).optional() }, (a) => lerAssuntos(porta, a));
  reg("assunto_registrar", "Registra o que foi conversado e decidido aqui, para a Joana do Estúdio continuar sem o Renato repetir. Não é ordem nem aprovação. 'regras' vira proposta de memória pendente do Renato.",
    { codigo: z.string().max(20).optional().describe("ASS-… para continuar um assunto"), titulo: z.string().max(160).optional(), projeto: z.string().max(40).optional(), resumo: z.string().min(10).max(2000), decisoes: l().describe("só o que o Renato disse"), pendencias: l(), regras: l(),
      tarefas: z.array(z.string().max(30)).max(8).optional(), encerrar: z.boolean().optional(), reabrir: z.boolean().optional(), outro_assunto: z.boolean().optional() }, (a) => registrarAssunto(porta, a), true);
}
