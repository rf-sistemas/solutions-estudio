// D7 · adaptador da pts-hml para D4 a D8 (PROPOSTA, NÃO IMPLANTADA). Leva o agente autenticado à execução única do D4:
//   POST /pts/v1/ordens/{ORD}/(receber|sinal|concluir|impedir)  →  public.pts_d4_acionamento(op, p)
// Não decide nada: quem confere dono, sessão, geração, prazo e janela é o banco. Aqui só entram o selo, a forma e o emissor DO TOKEN.
// deno-lint-ignore-file no-explicit-any
export const ROTA = /^\/pts\/v1\/ordens\/(ORD-\d{8}-[0-9A-Z]{8})\/(receber|sinal|concluir|impedir)$/;
const SESSAO = /^[A-Za-z0-9_-]{8,200}$/;
type R = { status: number; corpo: Record<string, unknown> };
const nao = (status: number, erro: string): R => ({ status, corpo: { erro } });

/** corpo aceito: { op, codigo, sessao, geracao?, progresso?, ponto?, detalhe? }. op e codigo repetem a rota porque o selo não cobre o endereço. */
export function pedidoDe(codigo: string, op: string, c: any): { p: Record<string, unknown> } | R {
  if (c?.codigo !== codigo || c?.op !== op) return nao(422, "op e codigo do corpo selado têm de ser os da rota");
  if (typeof c.sessao !== "string" || !SESSAO.test(c.sessao)) return nao(422, "sessão ausente ou fora do formato");
  const p: Record<string, unknown> = { codigo, sessao: c.sessao };
  if (op === "receber") return { p };
  if (!Number.isInteger(c.geracao) || c.geracao < 1) return nao(422, "geração ausente ou inválida");
  p.geracao = c.geracao;
  if (op === "sinal") {
    if (typeof c.progresso !== "string" || !c.progresso.trim() || c.progresso.length > 500) return nao(422, "progresso: texto de 1 a 500 caracteres");
    p.progresso = c.progresso;
    if (c.ponto !== undefined) {
      if (c.ponto === null || typeof c.ponto !== "object" || Array.isArray(c.ponto) || JSON.stringify(c.ponto).length > 4000) return nao(422, "ponto: objeto de até 4000 caracteres");
      p.ponto = c.ponto;
    }
    return { p };
  }
  if (typeof c.detalhe !== "string" || !c.detalhe.trim() || c.detalhe.length > 2000) return nao(422, "detalhe: texto de 1 a 2000 caracteres");
  p.detalhe = c.detalhe;
  return { p };
}

/** emissor = o do token, já autenticado pela pts-hml; o que vier no corpo com esse nome não é lido */
export async function executarOrdem(sb: any, emissor: string, codigo: string, op: string, corpo: any): Promise<R> {
  const x = pedidoDe(codigo, op, corpo); if (!("p" in x)) return x;
  const { data, error } = await sb.rpc("pts_d4_acionamento", { op, p: { ...x.p, emissor } });
  if (error) {
    // recusa do banco com texto próprio da Central sai; qualquer outra falha vira mensagem fixa e pode ser repetida (as quatro são idempotentes ou recusadas)
    if (error.code === "P0001" && /^central: /.test(String(error.message))) return nao(409, String(error.message).slice(0, 200));
    // P-1: ordem vencida, encerrada ou sem recebimento. Definitivo: repetir não adianta, e nada foi gravado
    if (error.code === "P0001" && /^CONCLUSÃO RECUSADA \(P-1\): /.test(String(error.message))) return nao(422, String(error.message).slice(0, 200));
    return nao(503, "acionamento de D4 a D8 indisponível: repita o mesmo pedido");
  }
  const { status, ...resto } = data ?? {};
  return Number.isInteger(status) ? { status, corpo: resto } : nao(503, "acionamento de D4 a D8 sem resposta válida");
}
