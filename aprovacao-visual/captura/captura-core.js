/*
 * Solutions Estúdio · Captura e manipulação de telas (D6, Demanda nº 20, etapa 4)
 * Núcleo das regras, sem tela: o que pode abrir dentro do Estúdio, como capturar,
 * região selecionada, projeto e versão detectados, troca navegar/desenhar,
 * posição da barra móvel e montagem do pedido (imagem, texto e áudio).
 *
 * Funciona no navegador (script clássico) e no Node (module.exports). Sem dependências,
 * sem rede, sem banco. Só dados fictícios. Não publica nada: todo pedido sai com
 * publicacao_autorizada: false.
 */
(function (raiz) {
  "use strict";

  const FORMATO = "sol.captura/1";
  const LIMITE_IMAGEM = 25 * 1024 * 1024;     // mesmo limite da importação do D6
  const LIMITE_ANEXOS = 10;
  const AUDIO_MAX_S = 300;
  const REGIAO_MIN = 8;                        // px: menor que isso é toque sem querer

  class Recusa extends Error {
    constructor(codigo, motivo) { super(motivo); this.codigo = codigo; this.motivo = motivo; }
  }

  // ---------- 1. o que pode abrir dentro do Estúdio ----------
  // Regra de isolamento: só a própria prévia do Estúdio (mesma origem e cadastrada como dele)
  // roda com permissão de mesma origem. Qualquer outro sistema, mesmo hospedado no mesmo site
  // (ex.: rf-sistemas.github.io/contas-por-empresa), abre ISOLADO: sem acesso ao Estúdio,
  // à sessão nem ao armazenamento dele. O Estúdio também não lê a tela dele.
  function origemDe(url, base) {
    try { const u = new URL(url, base); return { ok: true, url: u.href, origem: u.origin, protocolo: u.protocol, caminho: u.pathname }; }
    catch { return { ok: false }; }
  }
  function avaliarEndereco(url, { origemEstudio, base, confiaveis = [] } = {}) {
    const u = origemDe(url, base || origemEstudio);
    if (!u.ok) return { permitido: false, motivo: "endereço inválido" };
    if (!["https:", "http:", "file:"].includes(u.protocolo)) return { permitido: false, motivo: "só endereços https podem abrir no Estúdio" };
    if (u.protocolo === "http:" && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u.origem))
      return { permitido: false, motivo: "endereço sem https: abra em outra aba" };
    // "confiaveis": prefixos de caminho que são do próprio Estúdio (ex.: a prévia do pedido)
    const mesmaOrigem = u.origem === origemEstudio && u.origem !== "null";
    const doEstudio = mesmaOrigem && confiaveis.some((p) => u.url.startsWith(p));
    return {
      permitido: true, url: u.url, mesmaOrigem, isolado: !doEstudio,
      sandbox: doEstudio ? "allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
                         : "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox",
      motivo: doEstudio ? "tela do próprio Estúdio" : mesmaOrigem ? "outro sistema no mesmo site: abre isolado" : "outro site: abre isolado",
    };
  }

  // ---------- 2. como capturar (do melhor para o reserva) ----------
  // dom   : a tela é do próprio Estúdio (leitura permitida) → copia a tela sem pedir nada.
  // tela  : o navegador oferece captura de aba/tela (Chrome/Edge no computador) → pede permissão uma vez.
  // print : sempre disponível → print do tablet/computador, colar, arrastar ou escolher o arquivo.
  function escolherMetodos({ leituraPermitida = false, temCapturaTela = false, recorteElemento = false } = {}) {
    const m = [];
    if (leituraPermitida) m.push({ id: "dom", rotulo: "Copiar a tela", pergunta: false });
    if (temCapturaTela) m.push({ id: "tela", rotulo: recorteElemento ? "Capturar a aba (recorta o sistema)" : "Capturar a aba", pergunta: true });
    m.push({ id: "print", rotulo: "Importar print", pergunta: false });
    return m;
  }
  // erros do navegador → frase para a pessoa e próximo passo
  function explicarFalha(nome) {
    const t = {
      NotAllowedError: "A captura foi recusada ou cancelada. Use “Importar print”.",
      NotSupportedError: "Este navegador não captura a tela (comum no tablet). Use “Importar print”: tire o print com a S Pen ou os botões e cole aqui.",
      NotReadableError: "O aparelho não liberou a imagem da tela. Use “Importar print”.",
      SecurityError: "O sistema aberto não permite ser copiado. Use “Capturar a aba” ou “Importar print”.",
      AbortError: "A captura foi interrompida. Tente de novo ou use “Importar print”.",
    };
    return t[nome] || "Não deu para capturar direto. Use “Importar print”.";
  }

  // ---------- 3. região selecionada ----------
  function normalizarRegiao(a, b, lim) {
    let x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
    if (lim) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(lim.largura, x1); y1 = Math.min(lim.altura, y1); }
    const r = { x: Math.round(x0), y: Math.round(y0), largura: Math.round(x1 - x0), altura: Math.round(y1 - y0) };
    return r.largura >= REGIAO_MIN && r.altura >= REGIAO_MIN ? r : null;
  }
  // da tela (px CSS) para a imagem capturada (px reais, ex.: tablet com densidade 2)
  function escalarRegiao(r, de, para) {
    const sx = para.largura / de.largura, sy = para.altura / de.altura;
    return { x: Math.round(r.x * sx), y: Math.round(r.y * sy), largura: Math.round(r.largura * sx), altura: Math.round(r.altura * sy) };
  }

  // ---------- 4. projeto e versão: só com fonte confiável ----------
  // Ordem: (a) a própria página diz (meta sol-projeto/sol-versao, só legível na tela do Estúdio);
  //        (b) o Estúdio sabe (projeto aberto + versão do pedido em prévia, ou versão publicada do cadastro);
  //        (c) o endereço bate com o "Endereço publicado" de um projeto cadastrado.
  // Se as fontes discordam, não escolhe sozinho: marca "divergente" e pede confirmação.
  function detectarProjeto({ pagina = null, estudio = null, url = "", cadastro = [] } = {}) {
    const achados = [];
    if (pagina && pagina.projeto) achados.push({ projeto: String(pagina.projeto).toUpperCase(), versao: pagina.versao != null ? String(pagina.versao) : null, fonte: "página" });
    if (estudio && estudio.projeto) achados.push({ projeto: String(estudio.projeto).toUpperCase(), versao: estudio.versao != null ? String(estudio.versao) : null, fonte: estudio.fonte || "Estúdio" });
    if (url) {
      const p = cadastro.filter((c) => c.site && url.startsWith(c.site)).sort((a, b) => b.site.length - a.site.length)[0];
      if (p) achados.push({ projeto: String(p.codigo).toUpperCase(), versao: p.versao != null ? String(p.versao) : null, fonte: "endereço cadastrado" });
    }
    if (!achados.length) return { projeto: null, versao: null, fonte: "não identificado", confiavel: false, divergente: false };
    const projs = new Set(achados.map((a) => a.projeto));
    const vers = new Set(achados.filter((a) => a.versao).map((a) => a.versao));
    const prim = achados[0];
    if (projs.size > 1) return { projeto: null, versao: null, fonte: "divergente", confiavel: false, divergente: true, achados };
    const versao = vers.size > 1 ? null : prim.versao || achados.find((a) => a.versao)?.versao || null;
    return { projeto: prim.projeto, versao, fonte: achados.map((a) => a.fonte).join(" + "), confiavel: vers.size <= 1, divergente: vers.size > 1, achados };
  }

  // ---------- 5. navegar × desenhar ----------
  // Desenhar NUNCA mexe no sistema: os traços ficam numa camada por cima.
  // Voltar a navegar com traços na tela pede decisão: capturar junto ou descartar.
  function criarModo() {
    const s = { modo: "navegar", tracos: 0, pendente: false };
    return {
      get estado() { return { ...s }; },
      desenhar() { s.modo = "desenhar"; s.pendente = false; return s.modo; },
      desfez(n = 1) { s.tracos = Math.max(0, s.tracos - n); return s.tracos; },
      riscou(n = 1) { if (s.modo !== "desenhar") throw new Recusa(409, "só risca no modo desenhar"); s.tracos += n; return s.tracos; },
      navegar(opcao) {
        if (s.modo === "navegar") return { modo: "navegar" };
        if (s.tracos && !opcao) { s.pendente = true; return { modo: "desenhar", precisa: ["capturar", "descartar", "continuar"] }; }
        if (opcao === "continuar") { s.pendente = false; return { modo: "desenhar" }; }
        const capturar = opcao === "capturar" && s.tracos > 0;
        s.modo = "navegar"; s.tracos = 0; s.pendente = false;
        return { modo: "navegar", capturar };
      },
      alternar() { return s.modo === "navegar" ? { modo: this.desenhar() } : this.navegar(); },
    };
  }

  // ---------- 6. barra móvel: sempre inteira dentro da área ----------
  function prenderBarra(pos, barra, area, margem = 8) {
    const maxX = Math.max(margem, area.largura - barra.largura - margem), maxY = Math.max(margem, area.altura - barra.altura - margem);
    return { x: Math.round(Math.min(maxX, Math.max(margem, pos.x))), y: Math.round(Math.min(maxY, Math.max(margem, pos.y))) };
  }
  // ao soltar perto de uma borda, gruda nela (fica fácil de achar no tablet)
  function grudarBarra(pos, barra, area, dist = 28, margem = 8) {
    const p = prenderBarra(pos, barra, area, margem);
    if (p.x - margem < dist) p.x = margem;
    if (area.largura - (p.x + barra.largura) - margem < dist) p.x = Math.max(margem, area.largura - barra.largura - margem);
    if (p.y - margem < dist) p.y = margem;
    if (area.altura - (p.y + barra.altura) - margem < dist) p.y = Math.max(margem, area.altura - barra.altura - margem);
    return p;
  }

  // ---------- 7. pedido: imagem, texto e áudio ----------
  const TIPOS_ANEXO = ["captura", "regiao", "marcada", "print", "imagem", "audio"];
  function tamanhoDataUrl(d) { const i = String(d).indexOf(","); return i < 0 ? 0 : Math.floor((d.length - i - 1) * 3 / 4); }
  function validarAnexo(a) {
    if (!a || !TIPOS_ANEXO.includes(a.tipo)) throw new Recusa(400, "anexo de tipo desconhecido");
    if (typeof a.dados !== "string" || !/^data:(image|audio)\//.test(a.dados)) throw new Recusa(400, "anexo sem conteúdo de imagem ou áudio");
    if (a.tipo === "audio" ? !/^data:audio\//.test(a.dados) : !/^data:image\//.test(a.dados)) throw new Recusa(400, "conteúdo não combina com o tipo do anexo");
    if (!/^sha256:[0-9a-f]{64}$/.test(a.hash || "")) throw new Recusa(400, "anexo sem SHA-256");
    if (tamanhoDataUrl(a.dados) > LIMITE_IMAGEM) throw new Recusa(413, "anexo acima de 25 MB");
    if (a.tipo === "audio" && !(a.duracao > 0 && a.duracao <= AUDIO_MAX_S)) throw new Recusa(400, "áudio de 1 s a 5 min");
    if (a.tipo === "regiao" && !(a.origem && /^sha256:/.test(a.origem.hash_original || "") && a.origem.regiao)) throw new Recusa(400, "recorte sem referência à tela original");
  }
  function montarPedido({ autor, texto = "", anexos = [], deteccao = {}, confirmado = null, url = "", agora = new Date().toISOString() }) {
    if (!autor) throw new Recusa(401, "sem autor: todo pedido precisa de autoria");
    const t = String(texto).trim().slice(0, 4000);
    if (!t && !anexos.length) throw new Recusa(400, "escreva o pedido ou anexe uma imagem ou áudio");
    if (anexos.length > LIMITE_ANEXOS) throw new Recusa(413, `no máximo ${LIMITE_ANEXOS} anexos por pedido`);
    anexos.forEach(validarAnexo);
    // projeto/versão: o detectado só vale sozinho se for confiável; senão a pessoa confirma
    const alvo = confirmado && confirmado.projeto ? { projeto: String(confirmado.projeto).toUpperCase(), versao: confirmado.versao ? String(confirmado.versao) : null, fonte: "confirmado pela pessoa" }
      : deteccao.confiavel ? { projeto: deteccao.projeto, versao: deteccao.versao, fonte: deteccao.fonte } : null;
    if (!alvo) throw new Recusa(409, deteccao.divergente ? "projeto ou versão divergentes: confirme antes de enviar" : "confirme o projeto antes de enviar");
    const corpo = { formato: FORMATO, autor, criado_em: agora, texto: t, projeto: alvo.projeto, versao: alvo.versao, fonte_projeto: alvo.fonte, url: url || null,
      anexos: anexos.map((a) => ({ tipo: a.tipo, nome: a.nome || a.tipo, hash: a.hash, dados: a.dados, duracao: a.duracao || null, largura: a.largura || null, altura: a.altura || null, origem: a.origem || null })),
      publicacao_autorizada: false };
    return corpo;
  }

  // ---------- 8. traços do modo desenhar → marcações do D6 ----------
  // Pontos da tela (px CSS sobre o sistema) viram pontos da imagem capturada.
  function tracosParaMarcacoes(tracos, de, para) {
    const sx = para.largura / de.largura, sy = para.altura / de.altura, s = (sx + sy) / 2;
    return tracos.filter((t) => t.pontos && t.pontos.length > 1).map((t) => ({
      tipo: "caneta", cor: t.cor || "#e5484d", espessura: Math.max(1, Math.min(48, Math.round((t.espessura || 4) * s))),
      pontos: t.pontos.map((p) => (p[2] == null ? [+(p[0] * sx).toFixed(1), +(p[1] * sy).toFixed(1)] : [+(p[0] * sx).toFixed(1), +(p[1] * sy).toFixed(1), p[2]])),
    }));
  }

  // ---------- 9. equipamento: computador, 2 em 1 (Dell Inspiron, Windows 11) ou tablet (Galaxy Tab) ----------
  // Decide só o que muda de verdade: tamanho dos alvos, se a captura direta existe e qual é a rota do print.
  function perfilEquipamento({ toque = 0, ponteiroFino = false, ponteiroGrosso = false, android = false, ios = false, temCapturaTela = false } = {}) {
    const movel = android || ios;
    const perfil = movel ? "tablet" : toque > 0 && ponteiroFino ? "2em1" : toque > 0 && ponteiroGrosso ? "tablet" : "computador";
    const capturaDireta = temCapturaTela && !movel;
    return { perfil, capturaDireta, alvosGrandes: perfil !== "computador", atalhos: perfil !== "tablet",
      rotaPrint: movel ? ["compartilhar", "colar", "galeria"] : ["colar", "arquivo"] };
  }
  // Palma: depois da caneta, o toque não risca por um tempo (escrevendo, a mão apoia). Passado esse tempo,
  // o dedo volta a desenhar (no 2 em 1 a pessoa guarda a caneta e usa o dedo).
  const PALMA_MS = 2000;
  function tocarRisca(tipo, ultimaCaneta, agora) {
    if (tipo !== "touch") return true;
    return !(ultimaCaneta && agora - ultimaCaneta < PALMA_MS);
  }

  const api = { FORMATO, PALMA_MS, perfilEquipamento, tocarRisca, LIMITE_IMAGEM, LIMITE_ANEXOS, AUDIO_MAX_S, REGIAO_MIN, PUBLICACAO_LIGADA: false, Recusa,
    avaliarEndereco, escolherMetodos, explicarFalha, normalizarRegiao, escalarRegiao, detectarProjeto,
    criarModo, prenderBarra, grudarBarra, validarAnexo, montarPedido, tracosParaMarcacoes };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.CapturaCore = api;
})(typeof window !== "undefined" ? window : globalThis);
