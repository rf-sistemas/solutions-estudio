// Sessão REAL do agente para as fases da Central (D1, parecer D5 S-1): o identificador da sessão do Claude Code, nunca a execução do GitHub.
// Aceita só o formato de sessão (uuid, session_…, cse_…); qualquer outra coisa vira null e a ponte cai no comportamento antigo.
export const FORMATO_SESSAO = /^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]{6,80}|cse_[A-Za-z0-9]{6,80})$/;
export const sessaoReal = (v) => (typeof v === "string" && FORMATO_SESSAO.test(v.trim()) ? v.trim() : null);
/** campo sessão enviado à Central: a sessão real do pedido assinado; sem ela, a execução (ponte antiga) */
export const sessaoDaFase = (pedido, execucao) => sessaoReal(pedido?.sessao) ?? (execucao || null);
/** no lado do agente: a fase (e os pedidos "iniciar", "fases" e "reservar") leva a sessão desta conversa, se o pedido ainda não traz uma */
export const comSessao = (corpo, env = process.env) => (["fase", "fases", "iniciar", "reservar"].includes(corpo?.acao) && !corpo.sessao && sessaoReal(env.CLAUDE_CODE_SESSION_ID) ? { ...corpo, sessao: sessaoReal(env.CLAUDE_CODE_SESSION_ID) } : corpo);
