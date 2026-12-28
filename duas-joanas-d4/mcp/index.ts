// mcp-estudio v31 (D1, 25/12/2026, ORD-20261225-64CSUH6Z e ORD-20261225-XA77SL1B): v30.1 (0f22eae) SEM MUDANÇA + correção de operação do D8 (1dd9628) pelo encaixe dele.
// GERADO por composicao-v31/implantacao/gerar-v31.mjs: não editar à mão. Precisa, nesta ordem, de P-1, operacao.sql, validade.sql e correcao.sql no banco. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v30.1 (D1, 25/12/2026): v29 (2229d99) + validade das ordens novas = fim da janela + 2 h (prazo para concluir), limitada pela delegação vigente.
// GERADO por validade-pos-janela/implantacao/gerar-v30.mjs: não editar à mão. Precisa da P-1 (96d00c1) e de validade-pos-janela/sql/validade.sql no banco. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v29 (D1, 25/12/2026, ORD-20261225-0HD425HF): v28 + patch eb1124e SEM MUDANÇA + identificação por operação do D8 (901d284). GERADO por integracao-operacao/implantacao/gerar-v29.mjs: não editar à mão.
// Precisa de identificacao-operacao/sql/operacao.sql no banco ANTES. PROPOSTA, NÃO IMPLANTADA. Aplicar e voltar: integracao-operacao/LEIA-ME.md
// mcp-estudio v28 (D1, 25/12/2026, ORD-20261225-Q7VSLTZL): v27 corrigida (e8b99c1) SEM MUDANÇA + resposta vinculada (responde_a) no canal do Estúdio:
// o módulo do D4 (v5.5 + C-3c) sai de 916b55f para 9c1c9fe (main) e recebe o login da sessão (loginMcp). Precisa do SQL do canal v5.5 + C-3c no banco. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v27 (D1, 24/12/2026, ordem urgente): v26 que está no ar SEM MUDANÇA + a ferramenta estado_operacional (leitura consolidada e fechada
// da Central, public.joana_operacional) com balde próprio de 120/h; o balde de 60/h das demais ferramentas fica igual, agora com lote contado e hora de liberação no 429. PROPOSTA, NÃO IMPLANTADA.
// Os módulos da v26 são importados FIXADOS no commit 824ca80 (o mesmo código no ar). Volta: reimplantar a entrada da v26 (824ca80).
// mcp-estudio v26 (D1, 22/12/2026): v25 + textos da homologação real (leitura já autorizada, horário da Bahia, protocolo exato); mesmas portas e permissões; as 44 de antes iguais. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v25 (D1, 22/12/2026): v24 + BUSCA na memória de longo prazo (porta joana_memoria_busca da v1.8): 4 ferramentas próprias + rota explícita [busca]/[registro]/[linha]/[memória] na arquitetura; as 44 ferramentas de antes iguais. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v24 (D1, 22/12/2026): v23 + rota EXPLÍCITA de proposta de memória na propor_regra (título com a marca [memória]); lista de ferramentas igual. PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v23 (D1, 22/12/2026): v22 + bloco continuidade_joana na RESPOSTA da visao_geral (nome, descrição e parâmetros iguais). PROPOSTA, NÃO IMPLANTADA.
// mcp-estudio v22 (D1, 22/12/2026): a v17 que está no ar (código de 916b55f, mcp-estudio-v21) SEM MUDANÇA + as 5 ferramentas de
// CONTINUIDADE da Joana (joana-continuidade.ts): memória única compartilhada com a Joana do Estúdio e o mesmo painel. PROPOSTA, NÃO IMPLANTADA.
// Os módulos da v17 são importados FIXADOS no commit 916b55f (mesmo código no ar); só este arquivo e joana-continuidade.ts são novos.
// mcp-estudio v2.3 (OD 016 · C-01..C-05: a Joana ordena com login PRÓPRIO e ordem ORD/1 ASSINADA com a chave dela; retomar/cancelar = ordens assinadas).
// mcp-estudio v2.2 (OD 016, 13/12/2026: central de acionamento — ordem_emitir, central_atividade, ordem_retomar, ordem_cancelar). Base v2.1:
// mcp-estudio v2.1 (OD 015, 13/12/2026: Joana ↔ desenvolvedores — distribui ao dev1-claude, recado com destinatário, caixa de entrada
//   "pts_novidades" e leitura da entrega "pts_entrega"; o resto é idêntico à v2 ativa). Base:
// mcp-estudio v2 (SOL · OD 001 + OD 005 — ferramentas PTS de homologação, 12/12/2026) — servidor MCP do Solutions Estúdio para a JOANA (ChatGPT).
// Mesmo modelo do mcp-mr: login OAuth do Supabase (consentimento em /oauth-consent.html do Estúdio),
// só entra quem estiver ativo em mcp_acessos · 60 chamadas por hora · toda chamada vai para mcp_log.
// Ferramentas pequenas (nunca SQL livre). Nenhuma ferramenta mexe em sistema de cliente, no Motor, em chave ou em publicação.
// Escrita direta só em registro: demandas, comentários de demanda e achados de auditoria.
// Regra nova = PROPOSTA (mcp_propostas), que só vale depois de o Renato aprovar.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { McpServer } from "npm:@modelcontextprotocol/sdk@1.25.3/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.25.3/server/webStandardStreamableHttp.js";
import { z } from "npm:zod@3.25.76";
import { K, contexto, acionar, ligarJanela } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/pts-hml/central.ts";
import { conferirRoteamento, conferirDuplicata, conferirFinalidade, finalidadeDe } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/roteamento.ts";
import { ferramentasJoanaEstudio } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/9c1c9fed12ad5cd3da9e955df64e080589a458a0/joana-estudio-d4/mcp/joana-estudio.ts"; // D4 · Demanda 20 · 2ª missão: canal do Estúdio
import { resumoJanela, abertasDaFila } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/protocolo/joana-integral/v18/mcp-estudio-v31/janela-leitura.ts";   // v30.1: a do 916b55f + validade depois da janela (VJ-2)
import { aposJanela, limitar, maxDelegado, prazoDaJanela } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/protocolo/joana-integral/v18/mcp-estudio-v31/validade.ts";
import { protegerResumoJanela, limparTexto } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/protecao-dados.ts";       // M-1 (D3 6d6b6d6): projeção por lista fechada da central_janela
import { protegerPainelAtividade } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/protecao-atividade.ts";
import { registrarPassoProtegido, INTERRUPTOR as INTERRUPTOR_PASSO } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/protecao-passo.ts";   // PROT-1/PROT-2 (D5 aec1259) // O-M1-1 (D3 6d6b6d6): projeção por lista fechada da central_atividade
import { ligarRegistro } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/pts-hml/custodia.ts";
// v16 (D4, DEV102 3ª missão): fila classificada, próximo passo da coordenação, retomada segura e emissão com trava no banco
import { registrarCentralFila, registrarProximoPasso, registrarRetomada, centralComTravas } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/autonomia-d4/mcp/central-fila.ts";
// v16 final (D4, item 9 / V-6 do parecer D3 db9a5df): autoria da entrega pela API do GitHub (a Edge não tem clone git)
import { portaAutoriaGitHub } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/autonomia-d4/coordenacao/autoria-github.mjs";
import { rotear, proporMemoria, COMO_PROPOR, COMO_USAR_V24 } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/824ca80ae7a6edfecc4d3edd79648b77dbb149cc/protocolo/joana-integral/v17/mcp-estudio-v24/proposta-memoria.ts";
import { interpretar, executar, registrarBusca, COMO_BUSCAR } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/824ca80ae7a6edfecc4d3edd79648b77dbb149cc/protocolo/joana-integral/v18/mcp-estudio-v26/busca-memoria.ts";   // v25 (D1): memória de longo prazo
import { registrarContinuidade } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/824ca80ae7a6edfecc4d3edd79648b77dbb149cc/protocolo/joana-integral/v17/mcp-estudio-v22/joana-continuidade.ts";   // v22 (D1): continuidade ChatGPT ⇄ Solutions (mesmo arquivo da v22)
import { blocoContinuidade } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/824ca80ae7a6edfecc4d3edd79648b77dbb149cc/protocolo/joana-integral/v17/mcp-estudio-v23/visao-continuidade.ts";   // v23 (D1): ponte pela visao_geral
import { lerAssunto, chaveAssunto, registrarAssunto, lerAssuntos, registrarFerramentasAssunto, COMO_ASSUNTO } from "./assuntos.ts";   // v32 (D4): os assuntos das duas Joanas
import { registrarOperacional } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/operacional-joana/mcp/operacional.ts";   // v27 (D1): leitura consolidada da Central
import { lerOrcamento, orcar, jaFeita } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/protocolo/joana-integral/v18/mcp-estudio-v31/limite.ts";   // v27 (D1): orçamento por hora
import { registrarAvisos } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/avisos.ts";   // v17 (B9): a Joana lê os avisos (só leitura, projeção fechada)

import { comOperacao, type Operacao } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/284a471ed625a2208139a3a3596d75e69e07a0f2/correcao-operacao/mcp/operacao.ts";
const VERSAO_BASE = "mcp-estudio v2.15 (v17 candidata: v16 5e13325 + B9 central_avisos + canal Estúdio do D4 9835cf8 + CV-2 papel joana)";
const VERSAO = "mcp-estudio v32 (D4: v31 + assuntos das duas Joanas) sobre mcp-estudio v31 (D1: v30.1 + correção de operação do D8) sobre mcp-estudio v30.1 (D1: v29 + validade até 2 h depois da janela) sobre mcp-estudio v29 (D1: v28 + identificação por operação do D8) sobre mcp-estudio v28 (D1: v27 + resposta vinculada responde_a) sobre mcp-estudio v27 (D1: v26 + estado_operacional) sobre mcp-estudio v26 (D1: v25 + leitura sem pedir permissão, horário da Bahia e protocolo) sobre " + VERSAO_BASE;
const URL_SB = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FN = URL_SB.replace(/\/$/, "") + "/functions/v1/mcp-estudio";
const LIMITE_HORA = 60;
const ORCAMENTO = lerOrcamento(Deno.env.get("MCP_ORCAMENTO"));   // v27 (D1): ausente ou inválido = 60/h + 120/h da consolidada
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "WWW-Authenticate, mcp-session-id",
};
const admin = createClient(URL_SB, SERVICE, { auth: { persistSession: false } });
// T2-3 (DEV102): a JANELA/2 avalia saldo, escopo e bloqueio ANTES do /fire também no caminho da Joana (ordem_emitir), como na pts-hml.
// Sem isto a recusa do gatilho acionamento_guarda chegava como exceção e a ordem ficava "pendente", sem impedimento registrado.
ligarJanela(async (op: string, p: unknown) => { const { data, error } = await admin.rpc("pts_central_janela", { op, p }); if (error) throw new Error(error.message); return data; });
ligarRegistro(async () => { const { data, error } = await admin.rpc("pts_custodia_chave", { op: "ler", p: {} }); if (error) throw new Error(error.message); return data?.impressao ? data : null; },
  async (c) => { const { data, error } = await admin.rpc("pts_custodia_chave", { op: "aceitar", p: { impressao: c.impressao, anterior: c.anterior?.impressao ?? null,
    chave: { credencial: c.credencial, spki: c.spki, humano: c.humano, desde: c.desde ?? null } } });
    if (error || (data?.status ?? 200) >= 400) throw new Error("CUSTÓDIA: " + (error?.message || data.erro)); });

const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });
const semAuth = (msg: string) => json({ error: "unauthorized", error_description: msg }, 401, {
  "WWW-Authenticate": `Bearer resource_metadata="${FN}/.well-known/oauth-protected-resource"`,
});
const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const txt = (o: unknown) => ({ content: [{ type: "text" as const, text: typeof o === "string" ? o : JSON.stringify(o, null, 1) }] });
// v17 (D1): tipo de retorno explícito (any). Antes, com argumento 'as any', o T inferido era {} e gerava 7 erros de tipo (.filter/.length); comportamento igual.
const ok = (r: { data: any; error: any }): any => { if (r.error) throw new Error(r.error.message); return r.data; };

const PRIORIDADES = ["baixa", "media", "alta", "critica"] as const;
const TIPOS_DEMANDA = ["sistema", "infraestrutura", "seguranca", "ia", "dados", "outro"] as const;
const STATUS_DEMANDA = ["registrada", "em_analise", "aguardando_validacao", "aprovada", "em_desenvolvimento", "em_teste", "concluida", "cancelada"] as const;
const SEVERIDADES = ["critico", "alto", "medio", "baixo"] as const;

function montar(uid: string, clientId: string | null) {
  const server = new McpServer({ name: "Solutions Estúdio", version: "2.6.0" });
  const regBase = (nome: string, desc: string, schema: Record<string, z.ZodTypeAny>, fn: (a: any) => Promise<unknown>, escrita = false) => {
    server.registerTool(nome, { description: desc, inputSchema: schema, annotations: { readOnlyHint: !escrita, destructiveHint: false } } as any, async (args: any) => {
      const t0 = Date.now();
      try {
        const r = await jaFeita(admin, uid, nome, args, ORCAMENTO) ?? await fn(args || {});   // v27 (D1): sem MCP_ORCAMENTO, jaFeita devolve null sem consultar nada
        await admin.from("mcp_log").insert({ user_id: uid, client_id: clientId, ferramenta: nome, args, ok: true, ms: Date.now() - t0 });
        return txt(r);
      } catch (e) {
        const m = (e as Error).message || String(e);
        await admin.from("mcp_log").insert({ user_id: uid, client_id: clientId, ferramenta: nome, args, ok: false, erro: m, ms: Date.now() - t0 });
        return { ...txt("Erro: " + m), isError: true };
      }
    });
  };
  const reg = comOperacao(regBase, async (op, p) => ok(await admin.rpc("joana_operacao", { op, p: { ...p, login_mcp: uid } }) as any), z, () => K.novoIdOrdem(new Date()));
  // v22/v23 (D1): portas da continuidade; o login MCP (uid) vai junto e o banco confere que é o login ativo de papel 'joana'
  const portaMemoria = async (op: string, p: Record<string, unknown>) => ok(await admin.rpc("joana_memoria_mcp", { op, p: { ...p, login_mcp: uid } }) as any);
  const portaBusca = async (op: string, p: Record<string, unknown>) => ok(await admin.rpc("joana_memoria_busca", { op, p: { ...p, login_mcp: uid } }) as any);   // v25
  const portaVinculo = async (op: string, p: Record<string, unknown>) => ok(await admin.rpc("joana_vinculo", { op, p: { ...p, login_mcp: uid } }) as any);   // v32 (D4)
  const portaPainel = async (op: string, p: Record<string, unknown>) => ok(await admin.rpc("joana_integral_painel", { op, p: { ...p, login_mcp: uid } }) as any);
  const papelDe = async (u: string): Promise<string | null> => { const { data } = await admin.from("mcp_acessos").select("papel").eq("user_id", u).maybeSingle(); return (data as any)?.papel ?? null; };
  const projArg = { projeto: z.string().optional().describe("Sigla/id do projeto (ex.: mr, sol, nafs, rfl). Vazio = todos.") };

  // ---------------- LEITURA ----------------
  reg("visao_geral", "Painel do Solutions Estúdio: projetos atendidos, pedidos do Motor em andamento, demandas por situação, achados de auditoria abertos por severidade, custo de IA do mês e propostas esperando o Renato. Comece por aqui.", {}, async () => {
    const mes = hoje().slice(0, 7) + "-01";
    const [p, ped, d, a, c, pr] = await Promise.all([
      admin.from("projetos").select("id,sigla,nome,codigo,versao,ativo").order("ordem"),
      admin.from("pedidos").select("id,projeto,titulo,etapa,status,versao,criado_em").not("status", "in", "(publicado,cancelado)").order("id", { ascending: false }).limit(20),
      admin.from("demandas").select("status"),
      admin.from("auditorias").select("severidade,status"),
      admin.rpc("estudio_custo", { p_ini: mes, p_fim: hoje() }),
      admin.from("mcp_propostas").select("id").eq("status", "pendente"),
    ]);
    const conta = (L: any[], k: string) => L.reduce((o: any, x: any) => (o[x[k]] = (o[x[k]] || 0) + 1, o), {});
    return {
      servidor: VERSAO, hoje: hoje(),
      projetos: ok(p as any),
      pedidos_do_motor_em_andamento: ok(ped as any),
      demandas_por_situacao: conta(ok(d as any) || [], "status"),
      achados_abertos_por_severidade: conta((ok(a as any) || []).filter((x: any) => x.status === "aberto" || x.status === "em_correcao"), "severidade"),
      custo_ia_do_mes: ok(c as any),
      propostas_esperando_o_renato: (ok(pr as any) || []).length,
      legenda_etapas_do_motor: "1 pedido · 2 análise · 3 desenvolvimento · 4 aguardando aprovação do Renato · 5 publicado",
      // v23 (D1): memória aprovada + painel atualizado, para a Joana do ChatGPT continuar pelo plugin que já funciona
      continuidade_joana: await (async () => ({ ...(await blocoContinuidade(await papelDe(uid), portaMemoria, portaPainel)), como_usar: COMO_USAR_V24, como_propor: COMO_PROPOR, como_buscar: COMO_BUSCAR, como_registrar_assunto: COMO_ASSUNTO }))().catch(() => ({ disponivel: false, motivo: "falha ao montar a continuidade" })),
    };
  });
  reg("arquitetura", "Documentos de referência do Estúdio: arquitetura atual, ordens de desenvolvimento e decisões. Sem 'chave' lista os documentos; com 'chave' traz o texto inteiro.",
    { chave: z.string().optional().describe("Ex.: arquitetura-atual, ordem-001") }, async ({ chave }) => {
      // v25 (D1): só com a marca [busca]/[registro]/[linha]/[memória] no início da chave vira busca na memória; sem ela, nada muda
      const as = chaveAssunto(chave); if (as) return lerAssuntos(portaVinculo, as);   // v32 (D4): só com a marca [assunto]
      const b = chave ? interpretar(chave) : null;
      if (b) { if ("erro" in b) throw new Error(b.erro); return executar(b, portaBusca); }
      if (!chave) return ok(await admin.from("documentos").select("chave,titulo,versao,atualizado_em").order("chave") as any);
      const r = ok(await admin.from("documentos").select("*").eq("chave", chave).maybeSingle() as any);
      if (!r) throw new Error("documento não encontrado — chame arquitetura sem chave para ver a lista");
      return r;
    });
  reg("projetos", "Sistemas que o Estúdio desenvolve, com código, versão atual registrada, repositório, site e as regras do cliente que o Motor segue.", {}, async () =>
    ok(await admin.from("projetos").select("id,sigla,nome,codigo,versao,repo,arquivo,site,regras,ativo").order("ordem") as any));
  reg("regras_vigentes", "Regras em vigor: as do ecossistema (valem para todos os sistemas da Solutions) e as de cada cliente (que o Motor segue).", projArg, async ({ projeto }) => {
    let q = admin.from("regras").select("id,escopo,projeto,titulo,texto,origem,criado_em").eq("status", "vigente").order("id");
    const eco = ok(await q as any) || [];
    const pj = ok(await admin.from("projetos").select("id,nome,regras") as any) || [];
    return {
      ecossistema: eco.filter((r: any) => r.escopo === "ecossistema"),
      por_projeto: eco.filter((r: any) => r.escopo === "projeto" && (!projeto || r.projeto === projeto)),
      regras_do_cliente_no_motor: pj.filter((p: any) => !projeto || p.id === projeto).map((p: any) => ({ projeto: p.id, nome: p.nome, regras: p.regras })),
    };
  });
  reg("demandas", "Lista as demandas do ecossistema (o que precisa ser feito), com situação, prioridade e origem.",
    { ...projArg, status: z.enum(STATUS_DEMANDA).optional(), abertas: z.boolean().optional().describe("true = só as que não estão concluídas nem canceladas") },
    async ({ projeto, status, abertas }) => {
      let q = admin.from("demandas").select("*").order("id", { ascending: false }).limit(200);
      if (projeto) q = q.eq("projeto", projeto);
      if (status) q = q.eq("status", status);
      if (abertas) q = q.not("status", "in", "(concluida,cancelada)");
      return ok(await q as any);
    });
  reg("demanda_detalhe", "Uma demanda com todo o histórico de acompanhamento (comentários e mudanças) e o pedido do Motor ligado a ela, se houver.",
    { id: z.number().int().positive() }, async ({ id }) => {
      const d: any = ok(await admin.from("demandas").select("*").eq("id", id).maybeSingle() as any);
      if (!d) throw new Error("demanda não encontrada");
      const ev = ok(await admin.from("demanda_eventos").select("quando,por,texto").eq("demanda", id).order("id") as any);
      const ped = d.pedido ? ok(await admin.from("pedidos").select("id,titulo,etapa,status,versao,publicado_em").eq("id", d.pedido).maybeSingle() as any) : null;
      return { ...d, historico: ev, pedido_do_motor: ped };
    });
  reg("desenvolvimento", "Acompanha o desenvolvimento feito pelo Motor do Estúdio: pedidos, etapa, versão, status e as últimas mensagens de cada um. Só leitura.",
    { ...projArg, pedido: z.number().int().positive().optional().describe("Número do pedido para ver a conversa completa") },
    async ({ projeto, pedido }) => {
      if (pedido) {
        const p = ok(await admin.from("pedidos").select("id,projeto,titulo,resumo,etapa,status,versao,erro,criado_em,publicado_em").eq("id", pedido).maybeSingle() as any);
        if (!p) throw new Error("pedido não encontrado");
        const m = ok(await admin.from("mensagens").select("de,texto,em").eq("pedido", pedido).order("id") as any);
        return { ...p, conversa: m };
      }
      let q = admin.from("pedidos").select("id,projeto,titulo,resumo,etapa,status,versao,erro,criado_em,publicado_em").order("id", { ascending: false }).limit(50);
      if (projeto) q = q.eq("projeto", projeto);
      return { legenda: "etapa 1 pedido · 2 análise · 3 desenvolvimento · 4 aguardando aprovação · 5 publicado", pedidos: ok(await q as any) };
    });
  reg("testes", "Testes executados nos sistemas (resultado ok, falha ou alerta). Ainda não há testes automáticos: a lista começa a encher quando a homologação for montada.",
    projArg, async ({ projeto }) => {
      let q = admin.from("testes").select("*").order("executado_em", { ascending: false }).limit(200);
      if (projeto) q = q.eq("projeto", projeto);
      const L = ok(await q as any) || [];
      return L.length ? L : { aviso: "Nenhum teste registrado ainda. Testes automáticos fazem parte da homologação prevista na Diretriz Geral (achado SOL-03)." };
    });
  reg("auditorias", "Achados de auditoria classificados em crítico, alto, médio ou baixo e separados entre herdado e atual, com a situação de cada um.",
    { ...projArg, severidade: z.enum(SEVERIDADES).optional(), abertos: z.boolean().optional().describe("true = só os abertos ou em correção") },
    async ({ projeto, severidade, abertos }) => {
      let q = admin.from("auditorias").select("codigo,projeto,data,origem,titulo,detalhe,severidade,natureza,status").order("id");
      if (projeto) q = q.eq("projeto", projeto);
      if (severidade) q = q.eq("severidade", severidade);
      if (abertos) q = q.in("status", ["aberto", "em_correcao"]);
      return ok(await q as any);
    });
  reg("custos", "Custo da IA do Estúdio num período, em dólar e em reais (PTAX de venda do Banco Central), por modelo, e os custos de infraestrutura cadastrados.",
    { ini: z.string().optional().describe("AAAA-MM-DD; vazio = 1º dia do mês"), fim: z.string().optional().describe("AAAA-MM-DD; vazio = hoje") },
    async ({ ini, fim }) => {
      const d = (s?: string) => s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
      const i = d(ini) || hoje().slice(0, 7) + "-01", f = d(fim) || hoje();
      const ia = ok(await admin.rpc("estudio_custo", { p_ini: i, p_fim: f }) as any);
      const inf = ok(await admin.from("infra_itens").select("id,nome,provedor,custo_mensal_reais,custo_obs,vence_em").or("custo_mensal_reais.not.is.null,custo_obs.not.is.null") as any);
      return { ia_do_estudio: ia, infraestrutura: inf, aviso: "Custos de infraestrutura marcados 'a confirmar' ainda não foram levantados no painel de faturamento." };
    });
  reg("infraestrutura", "Inventário da infraestrutura do ecossistema: servidores, bancos, repositórios, sites, funções, APIs, chaves (só o nome e a validade, nunca o valor), backups e domínios.",
    { tipo: z.string().optional().describe("servidor, banco, repositorio, site, funcao, api, chave, backup, dominio"), ...projArg },
    async ({ tipo, projeto }) => {
      let q = admin.from("infra_itens").select("*").order("tipo").order("id");
      if (tipo) q = q.eq("tipo", tipo);
      if (projeto) q = q.eq("projeto", projeto);
      const L = ok(await q as any) || [];
      const vence = L.filter((x: any) => x.vence_em && x.vence_em <= new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10));
      return { itens: L, vencendo_em_45_dias: vence };
    });

  // ---------------- REGISTRO (não altera nenhum sistema) ----------------
  reg("registrar_demanda", "Registra uma demanda nova (algo que precisa ser feito). Só fica registrada: nada é desenvolvido nem publicado sem o Renato. Não escreva dado de paciente.",
    { titulo: z.string().min(5).max(200), descricao: z.string().min(10).max(4000), projeto: z.string().optional().describe("mr, sol, nafs, rfl… vazio = ecossistema"),
      tipo: z.enum(TIPOS_DEMANDA).optional(), prioridade: z.enum(PRIORIDADES).optional() },
    async (a) => {
      const r: any = ok(await admin.from("demandas").insert({ titulo: a.titulo, descricao: a.descricao, projeto: a.projeto || null, tipo: a.tipo || "sistema", prioridade: a.prioridade || "media", origem: "joana" }).select("id,status").single() as any);
      await admin.from("demanda_eventos").insert({ demanda: r.id, por: "joana", texto: "Demanda registrada pela Joana." });
      return { ok: true, id: r.id, situacao: "registrada — o Renato decide se e quando vai para desenvolvimento" };
    }, true);
  reg("comentar_demanda", "Acrescenta um comentário ao acompanhamento de uma demanda (análise, sugestão, resultado de verificação). Não muda a situação da demanda.",
    { id: z.number().int().positive(), texto: z.string().min(3).max(4000) },
    async ({ id, texto }) => {
      const d = ok(await admin.from("demandas").select("id").eq("id", id).maybeSingle() as any);
      if (!d) throw new Error("demanda não encontrada");
      ok(await admin.from("demanda_eventos").insert({ demanda: id, por: "joana", texto }) as any);
      await admin.from("demandas").update({ atualizado_em: new Date().toISOString() }).eq("id", id);
      return { ok: true };
    }, true);
  reg("registrar_achado", "Registra um achado de auditoria (problema encontrado), classificado em crítico, alto, médio ou baixo e em herdado ou atual. Só registra; a correção passa pelo Renato.",
    { titulo: z.string().min(5).max(200), detalhe: z.string().min(10).max(4000), severidade: z.enum(SEVERIDADES), natureza: z.enum(["herdado", "atual"]).optional(), projeto: z.string().optional() },
    async (a) => {
      const { count } = await admin.from("auditorias").select("id", { count: "exact", head: true }).eq("origem", "joana");
      const codigo = "JNA-" + String((count || 0) + 1).padStart(3, "0");
      const r: any = ok(await admin.from("auditorias").insert({ codigo, projeto: a.projeto || null, origem: "joana", titulo: a.titulo, detalhe: a.detalhe, severidade: a.severidade, natureza: a.natureza || "atual" }).select("codigo").single() as any);
      return { ok: true, codigo: r.codigo, situacao: "registrado — a correção passa pelo Renato" };
    }, true);

  // ---------------- PROPOSTA (só vale depois de o Renato aprovar) ----------------
  reg("propor_regra", "Propõe uma regra nova para o ecossistema ou para um projeto. As regras orientam todas as IAs e o Motor, por isso só entram em vigor depois que o Renato aprovar.",
    { titulo: z.string().min(5).max(200), texto: z.string().min(10).max(4000), escopo: z.enum(["ecossistema", "projeto"]).optional(), projeto: z.string().optional(), motivo: z.string().max(1000).optional() },
    async (a) => {
      const as = lerAssunto(a); if (as) return registrarAssunto(portaVinculo, as);   // v32 (D4): só com a marca [assunto] no título
      const rota = rotear(a);   // v24 (D1): só com a marca [memória] no título vira proposta de MEMÓRIA; sem ela, nada muda
      if (rota.rota !== "regra") return proporMemoria(rota, await papelDe(uid), portaMemoria);
      const r: any = ok(await admin.from("mcp_propostas").insert({ user_id: uid, tipo: "regra", projeto: a.projeto || null, resumo: "Regra: " + a.titulo, dados: a }).select("id").single() as any);
      return { ok: true, id: r.id, situacao: "PENDENTE de aprovação do Renato" };
    }, true);
  reg("minhas_propostas", "Lista as propostas da Joana e se o Renato aprovou, rejeitou ou ainda está pendente.", {}, async () =>
    ok(await admin.from("mcp_propostas").select("id,criado_em,tipo,projeto,resumo,status,decidido_em,resultado").eq("user_id", uid).order("id", { ascending: false }).limit(30) as any));

  // ---------------- PTS · REGISTRO CENTRAL DE HOMOLOGAÇÃO (OD 005) ----------------
  // A Joana registra, distribui e acompanha as tarefas entre os agentes. Nunca aprova, rejeita, cancela nem publica.
  const pts = async (acao: string, p: Record<string, unknown> = {}, o?: Operacao, passo?: string) => {
    const r: any = ok(await (o ? admin.rpc("joana_operacao", { op: "pts", p: { login_mcp: uid, operacao: o.id, acao, p, passo } }) : admin.rpc("pts_hml_joana", { p_acao: acao, p })) as any);
    if (r && r.erro) throw new Error(r.erro);
    return r;
  };
  // ---------------- ESTÚDIO · canal da Joana (D4 · Demanda 20 · 2ª missão): caixa, pedido, resposta, encaminhamento e anexos ----------------
  // nada aqui emite ordem, aciona agente, chama ou autoriza o Motor pago; estudio_anexo devolve imagem como imagem (registro bruto, com o mesmo mcp_log)
  // v17 (D1): adaptador de assinatura (o Reg do D4 tipa schema como Record<string, unknown>) + CV-2 do D3: responder e encaminhar
  // (as que escrevem em nome da Joana) exigem o papel "joana" em mcp_acessos, como o ordem_emitir; leitura continua para todo login liberado.
  // A conferência vem ANTES de qualquer chamada ao banco do canal.
  const SO_JOANA = new Set(["estudio_responder", "estudio_encaminhar"]);
  const exigirPapelJoana = async () => {
    const { data } = await admin.from("mcp_acessos").select("papel").eq("user_id", uid).maybeSingle();
    if (data?.papel !== "joana") throw new Error("só o login PRÓPRIO da Joana responde ou encaminha pedidos do Estúdio (este login é do papel " + (data?.papel || "?") + ")");
  };
  ferramentasJoanaEstudio((nome, desc, schema, fn, escrita) => reg(nome, desc, schema as Record<string, z.ZodTypeAny>,
    SO_JOANA.has(nome) ? async (a: any) => { await exigirPapelJoana(); return fn(a); } : fn, escrita), z, async (op, p) => ok(await admin.rpc("estudio_joana", { op, p }) as any), {
    criarTarefa: (p) => pts("criar", p),
    loginMcp: uid,   // v28 (D1): o banco confere que é o login ativo de papel 'joana' (CV-2 do D4 v5.1)
    lerAnexo: async (caminho) => { const { data, error } = await admin.storage.from("estudio-joana").download(caminho); if (error) throw new Error(error.message); return new Uint8Array(await data.arrayBuffer()); },
    regBruto: (nome, desc, schema, fn) => server.registerTool(nome, { description: desc, inputSchema: schema, annotations: { readOnlyHint: true, destructiveHint: false } } as any, async (args: any) => {
      const t0 = Date.now();
      try { const r = await fn(args || {}); await admin.from("mcp_log").insert({ user_id: uid, client_id: clientId, ferramenta: nome, args, ok: !r.isError, ms: Date.now() - t0 }); return r as any; }
      catch (e) { const m = (e as Error).message || String(e); await admin.from("mcp_log").insert({ user_id: uid, client_id: clientId, ferramenta: nome, args, ok: false, erro: m, ms: Date.now() - t0 }); return { ...txt("Erro: " + m), isError: true }; }
    }),
  });

  reg("pts_tarefas", "Lista as tarefas do registro PTS 1.2 (homologação): quem executa, quem revisa, situação, tentativas e custo. Filtre por estado (atribuida, em_execucao, executada, em_teste, aguardando_aprovacao, erro…) ou projeto.",
    { estado: z.string().optional(), projeto: z.string().optional() }, async ({ estado, projeto }) => pts("listar", { estado, projeto }));
  reg("pts_tarefa", "Detalhe de uma tarefa PTS: todos os eventos em ordem (estado, testes, custo, evidências), a conferência da cadeia de hash, o que está na caixa dos agentes e as decisões.",
    { tarefa: z.string().regex(/^TSK-[0-9]{8}-[0-9A-Z]{6}$/) }, async ({ tarefa }) => pts("detalhe", { tarefa }));
  reg("pts_caixa", "Trabalho pendente na caixa de cada agente (executar, auditar, corrigir). Mostra o que foi distribuído e ainda não foi pego.",
    { agente: z.string().optional().describe("motor-solutions, ia-propria, desenvolvedor-2, desenvolvedor-3…") }, async ({ agente }) => pts("caixa", { agente }));
  reg("pts_decisoes_pendentes", "O que está esperando o Renato: aprovações, limite de tentativas, limite de custo e impedimentos. A Joana só consulta; quem decide é o Renato.",
    {}, async () => pts("decisoes"));
  reg("pts_criar_tarefa", "Cria e distribui uma tarefa no registro PTS de homologação: define quem executa e quem revisa (nunca o mesmo) e o nível 1–5 (peso = nível). A tarefa cai na caixa do executor. Só projetos teste, sol e iap; nada vai para produção. Não escreva dado de paciente.",
    { titulo: z.string().min(5).max(200), descricao: z.string().max(4000).optional(),
      tipo: z.enum(["desenvolvimento","revisao","auditoria","teste","infraestrutura","analise","classificacao","resumo","conteudo","design","outro"]).optional(),
      executor: z.enum(["dev1-claude","motor-solutions","ia-propria","desenvolvedor-2"]).describe("dev1-claude = Desenvolvedor 1 (programação, pela ponte do GitHub)"), revisor: z.enum(["ia-propria","revisor-auto","desenvolvedor-3","motor-solutions","auditoria"]),
      nivel: z.number().int().min(1).max(5).optional(), risco: z.enum(["baixo","medio","alto","critico"]).optional(),
      projeto: z.enum(["teste","sol","iap"]).optional(), demanda: z.number().int().positive().optional() },
    async (a, o?: Operacao) => pts("criar", a, o), true);
  reg("pts_novidades", "Caixa de entrada da Joana: o que os desenvolvedores, revisores e o Renato registraram nas tarefas desde um momento (recados, entregas, testes, mudanças de situação). Use 'desde' com o 'agora' da consulta anterior para ver só o que é novo.",
    { desde: z.string().optional().describe("data/hora ISO; vazio = últimas 24 horas") }, async ({ desde }) => pts("novidades", { desde }));
  reg("pts_entrega", "Recebe a entrega de uma tarefa PTS: lista os arquivos registrados (código, testes, relatórios) com SHA-256 e, com conteudo=true, traz o texto de cada arquivo (até 200 KB cada).",
    { tarefa: z.string().regex(/^TSK-[0-9]{8}-[0-9A-Z]{6}$/), conteudo: z.boolean().optional() }, async ({ tarefa, conteudo }) => {
      const r: any = await pts("entrega", { tarefa });
      if (!conteudo) return r;
      for (const a of r.arquivos || []) {
        if (Number(a.bytes) > 200_000) { a.conteudo = "(maior que 200 KB — não trazido)"; continue; }
        const dl = await admin.storage.from("pts-hml").download(a.caminho);
        if (dl.error || !dl.data) { a.conteudo = "(armazenamento indisponível)"; continue; }
        const bytes = new Uint8Array(await dl.data.arrayBuffer());
        const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
        a.sha256_conferido = hex === a.sha256;
        try { a.conteudo = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { a.conteudo = "(arquivo binário)"; }
      }
      return r;
    });
  reg("pts_pedir_decisao", "Leva um impedimento de uma tarefa PTS para a fila de decisões do Renato (ex.: pedir cancelamento, falta de acesso, conflito entre agentes). A Joana não decide.",
    { tarefa: z.string().regex(/^TSK-[0-9]{8}-[0-9A-Z]{6}$/), motivo: z.string().min(5).max(500) }, async ({ tarefa, motivo }, o?: Operacao) => pts("pedir_decisao", { tarefa, motivo }, o), true);
  // ---------------- CENTRAL DE ACIONAMENTO (OD 016 · C-01..C-05) ----------------
  // Só o login com papel "joana" em mcp_acessos emite como Joana (C-05). A ordem é ORD/1 assinada com a chave Ed25519 da Joana
  // (segredo da função JOANA_ORD_CHAVE; a pública fica em custodia/chaves-ordens.json, autorizada pela passkey do Renato).
  // Conferida aqui com o núcleo único antes de entrar; o agente confere de novo. Retomar/cancelar = ordens assinadas (C-02/C-03).
  /** leitura da v15 (pts_central_leitura): só leitura, só ops 'janela' e 'abertas' */
  const leitura = async (op: "janela" | "abertas", p: Record<string, unknown>) => {
    const { data, error } = await admin.rpc("pts_central_leitura", { op, p });
    if (error) throw new Error("leitura da Central indisponível");
    if (data?.status >= 400) throw new Error("leitura da Central recusada");
    return data;
  };
  // v16 (D4): porta das travas (sql/d4_central_seguro.sql) — emitir_unico, acionar_seguro, abertas_chave, acionar_retomada, candidatos_retomada,
  // historico_tarefa (H-2) e parecer_autenticado (V-5)
  const centralD4 = async (op: string, p: Record<string, unknown>) => {
    const { data, error } = await admin.rpc("pts_central_d4", { op, p });
    // v16 (D1): nada cru do banco sai para a Joana — erro de chamada vira mensagem fixa; recusa leva o status e o motivo passado pelo
    // limparTexto do D3 (sem endereço, segredo, identificador de rotina); motivo que não passa limpo vira "[removido]"
    if (error) throw new Error("travas da Central indisponíveis");
    if (data?.status >= 400) throw new Error(`recusado pela Central (${Number(data.status) | 0}): ${limparTexto(data?.erro, 200) ?? "sem motivo"}`);
    return data;
  };
  const central = async (op: string, p: Record<string, unknown>) => {
    const { data, error } = await admin.rpc("pts_central", { op, p });
    if (error) throw new Error(error.message);
    if (data?.status >= 400) throw new Error(data.erro);
    return data;
  };
  const exigirJoana = async () => {
    const { data } = await admin.from("mcp_acessos").select("papel").eq("user_id", uid).maybeSingle();
    if (data?.papel !== "joana") throw new Error("só o login PRÓPRIO da Joana emite ordens (este login é do papel " + (data?.papel || "?") + ")");
    const chave = Deno.env.get("JOANA_ORD_CHAVE"), chaveId = Deno.env.get("JOANA_ORD_CHAVE_ID") || "j1";
    if (!chave) throw new Error("a chave de ordens da Joana ainda não foi configurada (segredo JOANA_ORD_CHAVE)");
    return { chave, chaveId };
  };
  const emitirAssinada = async (campos: Record<string, string | undefined>, horas: number, repositorio?: string, conhecidas?: string[], reserva?: string) => {
    const { chave, chaveId } = await exigirJoana();
    // roteamento (nota 363): antes de assinar, confere se a rotina do agente alcança o repositório da ordem — recusa aqui não gasta acionamento
    const rota = campos.para && !K.CLASSES_CONTROLE.includes(String(campos.classe)) ? conferirRoteamento(campos.para, String(campos.texto || ""), repositorio) : null;
    if (rota && !rota.ok) throw new Error(rota.motivo);
    // M-4 (item 4, 20/12): ordem aberta do MESMO agente e tarefa bloqueia ANTES de assinar — nada emitido, nenhum acionamento gasto.
    // Ordens antigas continuam tratáveis: ordem_retomar/ordem_cancelar não passam por aqui; e quem decide emitir mesmo assim
    // informa, em ordens_abertas_conhecidas, EXATAMENTE os códigos abertos (nenhuma ordem existente é cancelada nem alterada).
    // item 4 (20/12 12h41): a chave é agente + tarefa + FINALIDADE, a mesma da trava definitiva no banco (D4, emitir_unico)
    let duplicata: { conhecidas: string[]; finalidade: string } | null = null;
    if (campos.para && campos.tarefa && !K.CLASSES_CONTROLE.includes(String(campos.classe))) {
      const ef = conferirFinalidade(campos.texto); if (ef) throw new Error(ef);
      const fin = finalidadeDe(campos.texto, campos.tipo);
      // v16 (hunk 3 do D4, integrado pelo D1): a leitura é a da chave do banco (abertas_chave: sem superadas nem vencidas, mesma
      // d4_finalidade); conferirDuplicata recebe a finalidade calculada aqui, que tem de ser a MESMA da chave lida (senão recusa: falha fechada)
      const ab = await centralD4("abertas_chave", { para: campos.para, tarefa: campos.tarefa, tipo: campos.tipo, texto: campos.texto });
      if (ab?.chave !== `${campos.para}|${campos.tarefa}|${fin}`) throw new Error("duplicata: a chave lida no banco não confere com a da ordem; nada foi emitido");
      const d = conferirDuplicata(ab, conhecidas, campos.para, campos.tarefa, fin); if (!d.ok) throw new Error(d.motivo);
      if (d.conhecidas.length) duplicata = { conhecidas: d.conhecidas, finalidade: fin };
    }
    const agora = new Date(), iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");
    // v5.10 C3: com janela aberta para o agente, a validade é o FIM DA JANELA, nunca menos.
    // v30: + PRAZO_APOS_JANELA (2 h) para a sessão em curso concluir depois que a janela fecha. Acionar continua exigindo janela aberta
    // (o banco confere). Nunca passa da validade máxima da delegação vigente (lida do mesmo arquivo que confere a ordem logo abaixo).
    let expira = new Date(agora.getTime() + horas * 3600e3);
    if (campos.para) {
      const { data: jn } = await admin.rpc("pts_central_janela", { op: "situacao", p: {} });
      const ab = jn?.aberta; if (ab?.agentes && campos.para in ab.agentes && new Date(ab.fim) > agora) expira = new Date(aposJanela(Date.parse(ab.fim)));
    }
    expira = new Date(limitar(expira.getTime(), agora.getTime(), maxDelegado(await contexto())));
    const ordem: Record<string, string> = { versao: "ORD/1", ordem_id: reserva ?? K.novoIdOrdem(agora), emissor: "joana", chave_id: chaveId,
      emitida_em: iso(agora), expira_em: iso(expira) };
    for (const [k, v] of Object.entries(campos)) if (v !== undefined && v !== "") ordem[k] = v;
    const assinatura = await K.assinarEd25519(ordem, chave);
    const v = await K.conferirOrdem(ordem, assinatura, await contexto());
    if (!v.ok) throw new Error("ordem recusada: " + v.motivo);
    if (K.CLASSES_CONTROLE.includes(ordem.classe)) {
      const ref = await central("ordem_ref", { ordem_id: ordem.referencia });
      const m = K.conferirControle(ordem, ref?.ordem_id ? ref : null); if (m) throw new Error(m);
    }
    // v16 (D4, hunk 4): a emissão passa pela trava no banco (lock por chave: emissões concorrentes não duplicam; agente bloqueado por decisão não vira
    // impedimento — fica pendente para a rotina dele; simultânea no intervalo fica adiada); a lista conhecida do M-4 segue até o banco
    // H-3 (4ª missão): TODA emissão do MCP passa pela trava, inclusive controle (emitir_unico repassa reabrir/cancelar à regra oficial);
    // e o acionamento logo depois usa acionar_seguro (H-1: trava por agente + intervalo + sessão em curso, sem virar impedimento)
    const centralT = centralComTravas(central, centralD4);
    const r = await centralT("emitir", { ord: ordem, assinatura, conferida: true, origem: "joana_mcp", humano: "joana", cliente_oauth: clientId, conhecidas: duplicata?.conhecidas ?? [] });
    const alvo = r.id ?? (r.acionar ? r.id_referida : null);
    return { ...r, acionamento: alvo && r.acionar ? await acionar(centralT, alvo) : null, ...(rota ? { roteamento: { aviso: rota.aviso || null, alcance: rota.alcance } } : {}),
      ...(duplicata ? { duplicata: { aviso: "emitida com ordem aberta conhecida para o mesmo agente, tarefa e finalidade", finalidade: duplicata.finalidade, conhecidas: duplicata.conhecidas } } : {}) };
  };
  // OD 016 (D3 ev. 37): nota com 'para' a um agente da central vira TAMBÉM ordem ORD/1 assinada pela Joana (tipo informar), só no login
  // PRÓPRIO dela e dentro da delegação — a autoria, a delegação e a assinatura se preservam. Nota de qualquer outro login nunca desperta agente.
  reg("pts_comentar", "Registra uma nota da Joana no histórico de uma tarefa PTS. Com 'para' (o executor ou o revisor da tarefa), a nota cai na caixa desse agente. Se 'para' for um agente da central (dev1-claude, desenvolvedor-2, desenvolvedor-3) e o login for o PRÓPRIO da Joana, a nota também vira ordem assinada (informar) que desperta o agente pela central; para pedir execução, use ordem_emitir. Não muda a situação da tarefa.",
    { tarefa: z.string().regex(/^TSK-[0-9]{8}-[0-9A-Z]{6}$/), texto: z.string().min(3).max(4000), para: z.string().optional().describe("executor ou revisor da tarefa (ex.: dev1-claude, ia-propria)") },
    async ({ tarefa, texto, para }, op?: Operacao) => {
      const nota: any = await pts("nota", { tarefa, texto, para }, op, para && ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"].includes(para) ? "nota" : undefined);
      if (!para || !["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"].includes(para)) return nota;
      try {
        const o = await emitirAssinada({ classe: "hml_baixo_risco", para, tipo: "informar", tarefa, texto: "[nota convertida] " + texto }, 24, undefined, undefined, op?.reserva);
        return { ...nota, ordem: { codigo: o.codigo, acionamento: o.acionamento, aviso: "nota convertida em ordem ASSINADA pela Joana (informar)" } };
      } catch (e) {
        return { ...nota, ordem: null, aviso: "a nota ficou só na caixa e NÃO desperta o agente: " + String((e as Error).message) };
      }
    }, true);
  reg("ordem_emitir", "Central do Estúdio: emite uma ORDEM ASSINADA pela Joana para um desenvolvedor (dev1-claude, desenvolvedor-2, desenvolvedor-3), dentro da delegação autorizada pelo Renato. Precisa de uma tarefa PTS (TSK-…). Ao D3 só auditar, informar ou parar.", {
    para: z.enum(["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"]).describe("Agente destino"),
    tipo: z.enum(["executar", "revisar", "auditar", "informar", "parar"]),
    tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/).describe("Tarefa PTS da ordem"),
    texto: z.string().min(3).max(4000).describe("A ordem, objetiva (o que fazer, critério de pronto, limites)"),
    validade_horas: z.number().int().min(1).max(48).optional().describe("só sem janela aberta; com janela aberta para o agente a validade é o fim da janela + 2 h (prazo para concluir; acionar só com janela aberta)"),
    repositorio: z.string().max(140).optional().describe("Repositório onde o trabalho acontece (dono/nome, ex.: rf-sistemas/solutions-estudio). Se a rotina do agente não o alcança, a ordem NÃO é emitida e nenhum acionamento é gasto."),
    ordens_abertas_conhecidas: z.array(z.string().regex(/^ORD-\d{8}-[0-9A-Z]{8}$/)).max(20).optional().describe("Só para emitir apesar de ordem aberta do mesmo agente e tarefa: os códigos EXATOS das ordens abertas (a recusa por duplicata informa quais)."),
  }, async (a, o?: Operacao) => emitirAssinada({ classe: "hml_baixo_risco", para: a.para, tipo: a.tipo, tarefa: a.tarefa, texto: a.texto }, a.validade_horas || 24, a.repositorio, a.ordens_abertas_conhecidas, o?.reserva), true);
  reg("central_janela", "Central do Estúdio (só leitura): ANTES de emitir uma ordem, mostra a janela de acionamento (vigência, fim, minutos restantes, se aceita ordem nova, escopo) e, por agente, saldos da janela e das 24 h, intervalo, ordens abertas e custo estimado. Com tarefa, diz se uma ordem emitida agora seria acionada (pode_emitir_agora), o motivo (elegibilidade_motivo) e quando volta a poder (proximo_elegivel_em). Não abre, não fecha e não altera nada.", {
    agente: z.enum(["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"]).optional().describe("só este agente"),
    tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/).optional().describe("tarefa da ordem que você pensa emitir: confere escopo e duplicata"),
    finalidade: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/).optional().describe("finalidade da ordem que você pensa emitir (a do \"[finalidade: nome]\" no início do texto; sem marca, o tipo): a duplicata é por agente + tarefa + finalidade"),
  }, async (a) => {
      const { data: sit, error } = await admin.rpc("pts_central_janela", { op: "situacao", p: {} });
      if (error) throw new Error("janela ilegível no banco");
      const lj = await leitura("janela", { dias: 1 });
      // v16: ordens VIVAS pela classificação do D4 (pts_central_fila: sem superadas nem vencidas), as mesmas que a trava conta
      const { data: fila, error: ef } = await admin.rpc("pts_central_fila", { p: { agente: a.agente ?? null, tarefa: a.tarefa ?? null } });
      if (ef) throw new Error("fila da Central indisponível");
      const ab = abertasDaFila(fila);
      // v30.1: a mesma validade da emissão. Sem conseguir ler a delegação, vale o fim da janela (como na v29): nunca promete a mais.
      const prazo = prazoDaJanela(sit?.aberta?.fim, await contexto().catch(() => null));
      return protegerResumoJanela(resumoJanela(sit, lj, ab, new Date(), { agente: a.agente, tarefa: a.tarefa, finalidade: a.finalidade }, prazo));
    });
  reg("central_atividade", "Central do Estúdio: painel de atividade REAL das ordens (emitida, acionamento, recebida, sessão iniciada, execução, impedimento, conclusão) e situação dos canais. O painel traz no máximo 200 ordens do período; periodo.total diz quantas existem.", {
    dias: z.number().int().min(1).max(30).optional(),
  }, async (a) => {
      const dias = a.dias || 7, lj = await leitura("janela", { dias }), tot = lj?.ordens_no_periodo;
      const out: any = protegerPainelAtividade(await central("painel", { dias }));
      const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
      // P-6: o total vem do banco (o painel corta em 200 sem avisar); só números
      out.periodo = { dias, total_ordens: n(tot?.total), exibidas: Array.isArray(out?.ordens) ? out.ordens.length : null,
        truncado_pelo_banco: n(tot?.total) !== null && n(tot?.total)! > (n(tot?.limite_painel) ?? 200) };
      return out;
    });
  const controle = (classe: "reabrir" | "cancelar") => async (a: any) => {
    const ref = await central("ordem_ref", { ordem_id: a.codigo });
    if (!ref?.ordem_id) throw new Error("ordem inexistente");
    return emitirAssinada({ classe, referencia: a.codigo, tarefa: ref.tarefa, texto: a.detalhe || (classe === "reabrir" ? "impedimento resolvido" : "cancelada pela Joana") }, 24);
  };
  reg("ordem_retomar", "Central: retoma (ordem assinada 'reabrir') uma ordem IMPEDIDA que a própria Joana emitiu, depois que o impedimento foi resolvido.", {
    codigo: z.string().regex(/^ORD-\d{8}-[0-9A-Z]{8}$/), detalhe: z.string().min(3).max(500).optional(),
  }, controle("reabrir"), true);
  reg("ordem_cancelar", "Central: cancela (ordem assinada 'cancelar') uma ordem ainda aberta que a própria Joana emitiu.", {
    codigo: z.string().regex(/^ORD-\d{8}-[0-9A-Z]{8}$/), detalhe: z.string().min(3).max(500).optional(),
  }, controle("cancelar"), true);

  // v16 (D4): leituras para a coordenação autônoma, sobre o painel JÁ PROTEGIDO pela projeção do D3 (O-M1-1)
  const painelProtegido = async (op: string, p: Record<string, unknown>) => (op === "painel" ? protegerPainelAtividade(await central("painel", p)) : central(op, p));
  const situacaoJanela = async () => { const { data } = await admin.rpc("pts_central_janela", { op: "situacao", p: {} }); return data; };
  registrarCentralFila(reg, painelProtegido, z, situacaoJanela);
  // H-2: o próximo passo decide sobre o histórico INTEIRO da tarefa, lido no servidor.
  // PROT-1/PROT-2 (parecer D5 aec1259, D1): só existe com MCP_CENTRAL_PROXIMO_PASSO = "ligado" (ausente = não aparece e não consulta nada);
  // ligada, toda a saída passa pela projeção por lista fechada de protecao-passo.ts (motivo fixo, ordem reconstruída, erro fixo)
  registrarPassoProtegido(Deno.env.get(INTERRUPTOR_PASSO), reg, (regP) => registrarProximoPasso(regP, painelProtegido, z, { situacao: situacaoJanela, retomaveis: async () => (await centralD4("candidatos_retomada", {}))?.candidatos ?? [],
    historico: (tarefa: string) => centralD4("historico_tarefa", { tarefa }), autenticidade: (codigo: string) => centralD4("parecer_autenticado", { codigo }),
    // V-6: sem token de LEITURA próprio ou sem a lista de identidades do D3 confirmada pelo Renato, a porta falha fechado (decisão do Renato);
    // nada aqui cria credencial — os dois segredos são provisão do Renato (DISPARADOR-JOANA.md / CORRECOES-FINAIS-V16.md)
    autoria: portaAutoriaGitHub({ token: Deno.env.get("D4_AUTORIA_GITHUB_LEITURA") ?? undefined,
      repos: ["rf-sistemas/solutions-estudio", "rf-sistemas/ia-propria-solutions", "rf-sistemas/solutions-tests"],
      identidades: (() => { try { return JSON.parse(Deno.env.get("D4_AUTORIA_IDENTIDADES_D3") ?? "null"); } catch { return null; } })() } as any) }));   // v16 (D1): o padrão "repos = []" do .mjs do D4 vira never[] no deno check (3 TS2322); só tipo, sem efeito
  registrarRetomada(reg, central, centralD4, z, acionar);
  registrarAvisos(reg, async (fn: string, args: Record<string, unknown>): Promise<any> => { const r: any = await (admin as any).rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; }, z);
  // v22 (D1): memória única + painel; o login MCP (uid) vai junto e o banco confere que é o login ativo de papel 'joana'
  registrarContinuidade(reg as any, z, portaMemoria, portaPainel);
  registrarFerramentasAssunto(reg as any, z, portaVinculo);   // v32 (D4): aparecem quando o plugin for atualizado
  registrarBusca(reg as any, z, portaBusca);   // v25 (D1): aparecem quando o plugin for atualizado
  registrarOperacional(reg as any, z, async (fn: string, args: Record<string, unknown>) => ok(await admin.rpc(fn, args) as any), limparTexto);   // v27 (D1)
  return server;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const u = new URL(req.url);
  if (u.pathname.endsWith("/.well-known/oauth-protected-resource")) {
    return json({ resource: FN, authorization_servers: [URL_SB.replace(/\/$/, "") + "/auth/v1"], bearer_methods_supported: ["header"], resource_name: "Solutions Estúdio — Joana" });
  }
  if (req.method === "GET" && u.searchParams.get("saude") === "1") {
    // OD 016: autoteste da chave de ordens da Joana — assina um texto fixo com o segredo e confere com a chave PÚBLICA
    // (arquivo vigente no main ou, se ainda não houver, a proposta). Não revela nada do segredo e não emite ordem.
    const chave = Deno.env.get("JOANA_ORD_CHAVE"), chaveId = Deno.env.get("JOANA_ORD_CHAVE_ID") || null;
    let confere: boolean | null = null, fonte: string | null = null;
    if (chave) {
      try {
        const teste = { versao: "ORD/1", ordem_id: "ORD-20000101-AUTOTEST", emissor: "joana", chave_id: chaveId || "j1", classe: "autoteste", tarefa: "TSK-20000101-TESTE0",
          texto: "autoteste da chave", emitida_em: "2000-01-01T00:00:00Z", expira_em: "2000-01-01T00:00:01Z" };
        const sig = await K.assinarEd25519(teste, chave);
        for (const [nome, url] of [["main", "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/custodia/chaves-ordens.json"],
                                   ["proposta", "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/custodia-proposta/custodia/chaves-ordens.json"]]) {
          const r = await fetch(url, { headers: { "cache-control": "no-cache" } }); if (!r.ok) continue;
          const pub = (await r.json())?.chaves?.find((c: any) => c.emissor === "joana" && c.chave_id === (chaveId || "j1"))?.publica_b64url; if (!pub) continue;
          const k = await crypto.subtle.importKey("raw", K.b64u.dec(pub), { name: "Ed25519" }, false, ["verify"]);
          confere = await crypto.subtle.verify({ name: "Ed25519" }, k, K.b64u.dec(sig), new TextEncoder().encode(K.canonicoOrdem(teste))); fonte = nome; break;
        }
      } catch (_) { confere = false; }
    }
    return json({ ok: true, servidor: VERSAO, joana_chave: { configurada: !!chave, chave_id: chaveId, confere_com_publica: confere, fonte } });
  }
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!tok) return semAuth("faça o login no Solutions Estúdio");
  const db = createClient(URL_SB, ANON, { global: { headers: { Authorization: "Bearer " + tok } }, auth: { persistSession: false } });
  const g = await db.auth.getUser(tok);
  if (g.error || !g.data.user) return semAuth("login vencido ou inválido");
  const uid = g.data.user.id;
  let clientId: string | null = null;
  try { clientId = JSON.parse(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).client_id || null; } catch (_) { /* */ }
  const ac = await admin.from("mcp_acessos").select("ativo").eq("user_id", uid).maybeSingle();
  if (!ac.data || !ac.data.ativo) return json({ error: "forbidden", error_description: "este login não está liberado para a Joana (mcp_acessos)" }, 403);
  if (req.method === "POST") {   // v27 (D1): o mesmo balde de 60/h para tudo que já existia; a leitura consolidada conta no balde dela
    const cheio = await orcar(admin, uid, clientId, await req.clone().text(), ORCAMENTO);
    if (cheio) return json(cheio.corpo, 429, cheio.cabecalhos);
  }
  const server = montar(uid, clientId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const resp = await transport.handleRequest(req);
  const h = new Headers(resp.headers); Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
  return new Response(resp.body, { status: resp.status, headers: h });
});
