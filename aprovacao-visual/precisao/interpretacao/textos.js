/* D6 · interpretação de imagens — leitura de textos no próprio aparelho (Tesseract, código aberto, sem rede e sem custo).
 * Cada trecho é lido TRÊS vezes, em tamanhos diferentes. Só vale sem perguntar quando as leituras concordam e o formato fecha.
 *   recorte(img, caixa, altura)     o pedaço em cinza, letra escura em fundo claro, na altura que o leitor prefere
 *   decidir(leituras)               { texto, certeza: "alta" | "media" | "nenhuma", opcoes }
 *   criar(motor)                    motor = { reconhecer(bytesPGM) → { texto, confianca } }; guarda o que já leu
 */
(function (raiz) {
  "use strict";
  const LEITURAS = [[40, 1], [30, 1], [34, 0.7]];
  function recorte(img, c, alt, { gama = 1, margem = 10, ignorar } = {}) {
    const W0 = img.width, x0 = Math.max(0, Math.floor(c.x0)), y0 = Math.max(0, Math.floor(c.y0)), x1 = Math.min(W0, Math.ceil(c.x1)), y1 = Math.min(img.height, Math.ceil(c.y1)), w = x1 - x0, h = y1 - y0; if (w < 3 || h < 4) return null;
    const L = new Float32Array(w * h), d = img.data, hist = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * W0 + x + x0, k = i * 4, l = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114; L[y * w + x] = l; hist[l | 0]++; }
    // fundo: faixa mais comum (soma vizinhos, por causa do ruído da foto), medida em 4 partes na horizontal para acompanhar a luz
    const moda = (H) => { let b = 0, m = -1; for (let i = 0; i < 256; i++) { let s = 0; for (let j = -3; j <= 3; j++) s += H[i + j] || 0; if (s > m) { m = s; b = i; } } return b; }, bg = moda(hist), P = Math.max(1, Math.min(6, Math.round(w / 90))), bgs = Array.from({ length: P }, (_, p) => { const H = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = Math.floor(p * w / P); x < (p + 1) * w / P; x++) H[L[y * w + x] | 0]++; const b = moda(H); return Math.abs(b - bg) < 40 ? b : bg; });
    const fundo = (x) => { const u = Math.max(0, Math.min(P - 1, x / w * P - 0.5)), i = Math.floor(u), f = u - i; return bgs[i] * (1 - f) + (bgs[i + 1] ?? bgs[i]) * f; };
    const ds = new Float32Array(w * h), ord = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = L[y * w + x] - fundo(x); ds[y * w + x] = v; ord.push(v); } ord.sort((a, b) => a - b); const mn = -ord[Math.floor(ord.length * 0.01)], mx = ord[Math.floor(ord.length * 0.99)], esc = mn >= mx, amp = Math.max(mn, mx); if (amp < 14) return null;
    const T = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : Math.max(0, Math.min(1, (esc ? -ds[y * w + x] : ds[y * w + x]) / amp))); let a0 = w, a1 = -1, b0 = h, b1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (T(x, y) > 0.42) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; } const tw = a1 - a0 + 1, th = b1 - b0 + 1; if (tw < 2 || th < 4) return null;
    const z = Math.min(6, alt / th), W = Math.round(tw * z) + 2 * margem, H = Math.round(th * z) + 2 * margem, cub = (t) => { t = Math.abs(t); return t < 1 ? 1.5 * t * t * t - 2.5 * t * t + 1 : t < 2 ? -0.5 * t * t * t + 2.5 * t * t - 4 * t + 2 : 0; };
    const cab = `P5\n${W} ${H}\n255\n`, o = new Uint8Array(cab.length + W * H); for (let i = 0; i < cab.length; i++) o[i] = cab.charCodeAt(i);
    for (let y = 0; y < H; y++) { const v = (y - margem + 0.5) / z - 0.5 + b0, j = Math.floor(v), cy = [-1, 0, 1, 2].map((m) => cub(v - j - m)); for (let x = 0; x < W; x++) { const u = (x - margem + 0.5) / z - 0.5 + a0, i = Math.floor(u); let s = 0; for (let n = -1; n < 3; n++) { const cx = cub(u - i - n); if (cx) for (let m = -1; m < 3; m++) s += T(i + n, j + m) * cx * cy[m + 1]; } o[cab.length + y * W + x] = 255 - Math.round(Math.max(0, Math.min(1, s)) ** gama * 255); } }
    talvez = false; return { pgm: o, cerquilha: cerquilha(o.subarray(cab.length), W, H, margem), largura: W, altura: H, escala: z, contraste: amp, talvez, altura_letra: th, tinta: { x0: x0 + a0, y0: y0 + b0, x1: x0 + a1 + 1, y1: y0 + b1 + 1 } };
  }
  let talvez = false;
  /** o primeiro sinal é um "#"? Um buraco só no meio e quatro pontas para fora: o leitor costuma trocar por 8 ou H */
  function cerquilha(p, W, H, m) { const T = (x, y) => p[y * W + x] < 128, col = (x) => { let n = 0; for (let y = m; y < H - m; y++) if (T(x, y)) n++; return n; }; let a = m; while (a < W && !col(a)) a++; let b = a; while (b < W && col(b)) b++; const h = H - 2 * m, w = b - a; if (w < 0.35 * h || w > 1.1 * h) return false; let y0 = m, y1 = H - m - 1; const lin = (y) => { let r = 0, d = false; for (let x = a; x < b; x++) { const t = T(x, y); if (t && !d) r++; d = t; } return r; }, vert = (x) => { let r = 0, d = false; for (let y = m; y < H - m; y++) { const t = T(x, y); if (t && !d) r++; d = t; } return r; }; while (y0 < y1 && !lin(y0)) y0++; while (y1 > y0 && !lin(y1)) y1--; const k = Math.max(1, Math.round(0.07 * h)), q = Math.max(1, Math.round(0.08 * w)); if ([0.03, 0.06, 0.09, 0.12].some((f) => { const d = Math.max(1, Math.round(f * h)); return lin(y0 + d) === 2 && lin(y1 - d) === 2; })) talvez = true; return lin(y0 + k) === 2 && lin(y1 - k) === 2 && vert(a + q) === 2 && vert(b - 1 - q) === 2 && lin(Math.round((y0 + y1) / 2)) === 2; }
  // ---------- formatos em que um engano fica visível
  const TRACO = "\\-\u2010-\u2015\u2212", NEG = new RegExp(`^[^\\p{L}\\p{N}(]*[${TRACO}]\\s*(?=(R\\$\\s?)?[.,]?\\d)`, "u"), NEG_FIM = new RegExp(`^\\(?(R\\$\\s?)?[\\d.,]+[${TRACO}]$`), PONTAS = new RegExp(`^[\\s.,;:${TRACO}]+|[\\s;:${TRACO}]+$`, "g");
  /** Tira só o que é sujeira de leitura. O sinal de menos NUNCA é sujeira quando vem um número depois (-318,00 · − 318,00 · -R$ 318,00) ou logo antes do fim (318,00-). */
  function limpo(t) {
    const x = String(t || "").replace(/[\u2018\u2019\u201c\u201d"'`|_~]+/g, "").replace(/\s+/g, " ").trim().replace(/^[[\]{}()lI]\s+(?=\p{Lu})|\s+[[\]{}()]$/gu, ""), fim = NEG_FIM.test(x), m = NEG.exec(x), r = (m ? x.slice(m[0].length) : x).replace(PONTAS, "").trim();
    return (m ? "-" : "") + r + (fim && !m ? "-" : "");
  }
  const junto = (t) => limpo(t).replace(/\s+/g, "").toLowerCase(), negativo = (t) => /^-|^R\$\s?-|^\(.*\d.*\)$|\d-$/.test(limpo(t));
  /** código que mistura letra e número com sinais que o leitor troca (0/O/Q, 1/I, 5/S, 7/T, 8/B…): cinco leituras iguais podem estar todas erradas */
  const codigoAmbiguo = (t) => String(t).split(/[\s\-./]+/).some((p) => /\d/.test(p) && /\p{L}/u.test(p) && (/[OQDISZBGTl]/.test(p) || /\p{L}[012568]\p{L}|^[012568]\p{L}{2,}\d|\p{L}[012568]$/u.test(p))) && !/^\d+([.,]\d+)?\s?\p{Ll}{1,3}$/u.test(t);
  function formato(t) { // "ok" confirma · "ruim" contradiz · null não diz nada
    const x = limpo(t); if ((x.match(/\(/g) || []).length !== (x.match(/\)/g) || []).length || /[[\]{}<>\\]/.test(x)) return "ruim"; if (/[\p{L}\d]\$|\$\p{L}|\p{L}\d\p{L}|[\p{L}\d]!/u.test(x.replace(/^-?\(?R\$/, ""))) return "ruim";   // símbolo no meio de palavra
    if ((/^(\p{Ll}|\p{L}\p{L})$/u.test(x) && x !== x.toUpperCase()) || /(^|\s)(2[4-9]|[3-9]\d):\d{2}/.test(x) || /:[6-9]\d(\s|$)/.test(x) || /\d.*!|[.,][^\d\s]*$|\d[oOlI]$|^[oOlI]\d/.test(x)) return "ruim"; if (!/\d/.test(x)) return null;   // "n", "sm", "4o": número lido como letra
    if (/R\s*[\$S5]/i.test(x) || /,\d{2}$/.test(x)) return /^-?\(?(R\$ ?)?-?\d{1,3}(\.\d{3})*,\d{2}\)?$/.test(x) ? "ok" : "ruim";
    let m = x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})( \d{1,2}:\d{2})?$/); if (m) return +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 && m[1].length === 2 && m[2].length === 2 && m[3].length !== 3 ? "ok" : "ruim";
    if (/^[\d.,/\-:() %+]+$/.test(x)) return /[.,/\-:]{2}|^[.,/]|[.,/\-]$/.test(x) || (/\/\d+\//.test(x) && !/^\d{2,3}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(x)) ? "ruim" : null;
    return null;
  }
  // palavras comuns em telas de sistema: quando a leitura fica a UMA letra de uma delas, é quase sempre engano ("Cancetar"), então pergunta
  const PALAVRAS = new Set("agendar reagendar publicar arquivar assinar pagar receber conciliar emitir reenviar vincular desvincular liberar reservar ativo inativo permitir permissao permissoes bloquear bloqueio hoje ontem amanha semana evento eventos redefinir recusar recusa negar aceitar rejeitar concluir adiar lembrar depois agora sempre nunca vez pular proxima anterior iniciar parar pausar retomar compartilhar baixe abra toque mandar mover ligar desligar ativar desativar instalar desinstalar conectar desconectar configuracoes ajustar ajuste ajustes tela telas print sincronizar notificacoes mensagem mensagens agenda calendario camera microfone localizacao download upload conferir reabrir encerrar mesclar notificar duplicar transferir desfazer refazer zerar repetir responder marcar desmarcar agendar relatorios funcionarios veiculo veiculos visita loja deposito site abrir acao acessar adicionar agencia ajuda alterar analise anexar anexo aplicar aprovar aprovado aprovada aberto aberta arquivo ativo ativa atualizar atrasado avancar bairro baixar banco bloqueado boleto buscar cadastro cadastrar calcular cancelar cancelado cancelada cargo cartao categoria celular centro cidade cliente clientes codigo compra compras concluido concluida concluir confirmar conta contas continuar contrato copiar credito criar custo dados data debito departamento desconto descricao destino detalhes documento documentos dinheiro editar email emissao emitir empresa endereco entrada entrega entregue enviar enviado enviada estado estoque excluir exportar faturado faturar fechar ficha filial filtrar filtro financeiro finalizar forma fornecedor fornecedores frete funcionario gerar gravar grupo historico hora horario imprimir inativo incluir inicio inscricao item itens juros lancamento lancamentos limpar lista local marca mensal modelo motorista movimento multa municipio nome nota notas novo nova numero observacao observacoes origem ordem orcamento pagamento pagamentos pagar pago paga parcela parcelas pedido pedidos pendente pendentes periodo pesquisar placa prazo preco produto produtos proposta proximo quantidade receber recebido recebimento referencia relatorio remover responsavel restaurar resumo saida salario saldo salvar selecionar senha serie servico servicos setor situacao solicitar status subtotal tarefa telefone tipo titulo titulos total totais transferencia transferir transportadora unidade unitario usuario usuarios validade valor valores vencido vencida vencimento venda vendas vendedor veiculo visualizar voltar cnpj cpf cep aceitar agrupar anterior arquivar assinar ativar autorizar bloquear conciliar conferir contagem desativar desbloquear descartar desmarcar detalhar devolver duplicar entrar estornar expandir importar iniciar liberar marcar mostrar ocultar ordenar pausar processar reabrir recolher recusar reenviar registrar rejeitar remarcar renegociar reprovar retomar sair separar sincronizar validar".split(" "));
  const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // trocada: letras de desenho parecido; o leitor erra igual todas as vezes
  function estranha(t) { // devolve a palavra conhecida que está a uma letra de distância, se houver
    for (const p of semAcento(t).split(/[^\p{L}]+/u)) { if (p.length < 4 || PALAVRAS.has(p)) continue; for (const q of PALAVRAS) { if (Math.abs(q.length - p.length) > 1 || q.length < 4) continue; let i = 0, a = p.length, b = q.length; while (i < a && i < b && p[i] === q[i]) i++; while (a > i && b > i && p[a - 1] === q[b - 1]) { a--; b--; } if (a - i <= 1 && b - i <= 1) return { lida: p, conhecida: q, trocada: a - i === 1 && b - i === 1 && ["oe", "ce", "co", "il", "nu"].some((k) => k.includes(p[i]) && k.includes(q[i])) }; } } return null;
  }
  const BORDA = /[|[\]{}_~=<>\\]|(^|\s)[-—.,:;*•«»]+(\s|$)/u;
  /** leituras: [{ texto, confianca }] na ordem de LEITURAS */
  function decidir(ls) {
    const v = ls.map((l) => ({ t: limpo(l.texto), c: l.confianca || 0 })).filter((l) => l.t && /[\p{L}\p{N}]/u.test(l.t)); if (!v.length) return { texto: null, certeza: "nenhuma", opcoes: [] };
    const g = new Map(); for (const l of v) { const k = junto(l.t), e = g.get(k) || { t: l.t, q: 0, c: 0 }; e.q++; if (l.c > e.c) { e.c = l.c; e.t = l.t; } g.set(k, e); }
    const o = [...g.values()].map((e) => ({ ...e, f: formato(e.t) })).sort((a, b) => (b.f === "ruim" ? 0 : 1) - (a.f === "ruim" ? 0 : 1) || b.q - a.q || b.c - a.c), a = o[0], num = /\d/.test(a.t);
    // opção que é só resto de borda ou divisória, ou outra opção com um pedaço solto na ponta, não é oferecida
    const digs = [...new Set(v.map((l) => l.t.replace(/\D/g, "")))], digitos = v.length === ls.length && digs.length === 1 && digs[0] && v.every((l) => !/\p{L}/u.test(l.t)) ? { t: digs[0], menos: v.some((l) => negativo(l.t)), sinais: new Set(v.map((l) => negativo(l.t))).size, c: Math.max(...v.map((l) => l.c)) } : null;   // todos os números iguais: se faltar algo, é só a pontuação
    const util = (e) => { const t = e.t.replace(/\s/g, ""); return !BORDA.test(e.t) && (t.match(/[\p{L}\p{N}]/gu) || []).length >= 0.6 * t.length; }, semPonta = (t) => junto(t.replace(/^\S\s+(?=\S{2})|(?<=\S{2})\s+\S$/gu, "")), boas = o.filter((e) => util(e) && !(e.f === "ruim" && o.some((k) => k !== e && k.f !== "ruim" && util(k)))).filter((e, i, v) => !v.some((k, j) => j !== i && semPonta(e.t) === junto(k.t) && junto(e.t) !== junto(k.t)));
    const alta = a.f !== "ruim" && a.q === ls.length && a.c >= (num ? 60 : 50), quase = a.f === "ok" && a.q >= 2 && a.c >= 70 && o.slice(1).every((e) => e.f === "ruim");
    const soLetras = !num && a.f !== "ruim" && a.q >= 2 && a.c >= 80 && o.slice(1).every((e) => e.t.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase() === a.t.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase());   // só o acento diverge
    const e = estranha(a.t), plural = e && (e.lida === e.conhecida + "s" || e.conhecida === e.lida + "s" || /[aoe]$/.test(e.lida) && /[aoe]$/.test(e.conhecida) && e.lida.slice(0, -1) === e.conhecida.slice(0, -1)); if (e && !plural && (e.trocada || !(ls.length >= 5 && a.q === ls.length && a.c >= 88))) { const cor = a.t.split(/(\s+)/).map((w) => (semAcento(w) === e.lida ? (w[0] === w[0].toUpperCase() ? e.conhecida[0].toUpperCase() + e.conhecida.slice(1) : e.conhecida) : w)).join(""); return { texto: a.t, certeza: "media", confianca: Math.round(a.c), opcoes: [...new Set([...boas.map((k) => k.t), cor])].slice(0, 4) }; }
    return { texto: a.t, certeza: alta || quase || soLetras ? "alta" : a.c >= 30 || a.q > 1 ? "media" : "nenhuma", confianca: Math.round(a.c), iguais: a.q === ls.length ? a.q : 0, meio: v.map((l) => l.c).sort((x, y) => x - y)[v.length >> 1], digitos, opcoes: boas.filter((e) => e.c >= 20 || e.q > 1).slice(0, 3).map((e) => e.t) };
  }
  /** opções sem relação com a melhor leitura ("ÇA" ao lado de "vêr os textos e i") só confundem: ficam as que diferem dela em poucas letras; se nem duas se parecem, nenhuma é oferecida */
  function parecidas(ops) {
    if (ops.length < 2) return ops; const n = (t) => semAcento(t).replace(/[^\p{L}\p{N}]/gu, ""), dist = (a, b) => { let v = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const w = [i]; for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = w; } return v[b.length]; }, perto = (a, b) => { const x = n(a), y = n(b); return dist(x, y) <= Math.max(1, Math.ceil(0.5 * Math.min(x.length, y.length))) ; };
    const [a, ...r] = ops, boas = r.filter((t) => perto(a, t)); if (boas.length) return [a, ...boas]; return n(a).length >= 4 && !BORDA.test(a) && ops.every((t) => n(t).length <= n(a).length) ? [a] : [];
  }
  /**
   * "O10" lido como "010" e "I14" como "114": o leitor erra igual em todos os tamanhos, então quem decide é o DESENHO do sinal.
   * O "O" é quase tão largo quanto alto, o zero é estreito; o "I" é igual dos dois lados, o "1" tem a bandeira só na esquerda.
   * Devolve o texto com a letra no lugar do número, ou null quando o desenho confirma os números (ou não dá para separar os sinais).
   */
  function letraNoNumero(img, caixa, texto) {
    const ps = String(texto).split(/\s+/), alvo = ps.map((p) => /^\d{2,6}$/.test(p) && /[01]/.test(p)); if (!alvo.some(Boolean)) return null;
    const x0 = Math.max(0, Math.round(caixa.x0)), y0 = Math.max(0, Math.round(caixa.y0)), w = Math.min(img.width, Math.round(caixa.x1)) - x0, h = Math.min(img.height, Math.round(caixa.y1)) - y0; if (w < 8 || h < 8) return null;
    const L = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = ((y + y0) * img.width + x + x0) * 4; L[y * w + x] = 0.3 * img.data[k] + 0.59 * img.data[k + 1] + 0.11 * img.data[k + 2]; }
    const fundo = Float32Array.from(L).sort()[(w * h) >> 1]; let forte = 0; for (const v of L) forte = Math.max(forte, Math.abs(v - fundo)); if (forte < 50) return null; const t = (x, y) => Math.min(1, Math.abs(L[y * w + x] - fundo) / forte);
    const gs = []; for (let x = 0; x < w; x++) { let tem = false; for (let y = 0; y < h && !tem; y++) tem = t(x, y) > 0.35; const u = gs.at(-1); if (tem) { if (u && u.b === x - 1) u.b = x; else gs.push({ a: x, b: x }); } }
    const vaos = gs.slice(1).map((g, i) => ({ i: i + 1, v: g.a - gs[i].b })).sort((a, b) => b.v - a.v).slice(0, ps.length - 1).map((k) => k.i).sort((a, b) => a - b), grupos = [0, ...vaos].map((i, k, v) => gs.slice(i, v[k + 1] ?? gs.length)); if (grupos.length !== ps.length) return null;
    const novo = ps.map((p, k) => { const g = grupos[k]; if (!alvo[k] || g.length !== p.length) return p; return [...p].map((c, i) => { if (c !== "0" && c !== "1") return c; const { a, b } = g[i]; let y1 = -1, y2 = -1; for (let y = 0; y < h; y++) for (let x = a; x <= b; x++) if (t(x, y) > 0.35) { if (y1 < 0) y1 = y; y2 = y; } const lar = b - a + 1, alt = y2 - y1 + 1; if (alt < 8) return c;
      if (c === "0") return lar / alt > 0.79 ? "O" : c;
      const centro = (de, ate) => { let m = 0, n = 0; for (let y = Math.round(y1 + de * alt); y < y1 + ate * alt; y++) for (let x = Math.max(0, a - 1); x <= Math.min(w - 1, b + 1); x++) { const v = t(x, y); if (v > 0.08) { m += v * x; n += v; } } return n ? m / n : 0; };   // o alto do "1" pende para a esquerda da haste; o do "I" não
      return Math.abs(centro(0, 0.32) - centro(0.45, 0.8)) < 0.015 * alt ? "I" : c; }).join(""); }).join(" ");
    return novo === ps.join(" ") ? null : novo;
  }
  function criar(motor) {
    const feito = new Map();
    async function ler(img, caixa, chave = "", so = "") {   // so: sinais aceitos, quando se sabe que ali só cabe número
      const k = chave + so + [caixa.x0, caixa.y0, caixa.x1, caixa.y1].map(Math.round).join(","); if (feito.has(k)) return feito.get(k);
      const p = (async () => { const ls = []; let r0 = null; for (const [alt, gama] of LEITURAS) { const r = recorte(img, caixa, alt, { gama }); if (!r) break; r0 = r0 || r; if (r.cerquilha) r0.cerquilha = true; if (r.talvez) r0.talvez = true; ls.push(await motor.reconhecer(r.pgm, so)); }
        const mais = async () => { if (ls.length === 3) for (const alt of [52, 25]) { const r = recorte(img, caixa, alt); if (r) ls.push(await motor.reconhecer(r.pgm, so)); } };        // letra miúda, foto ou palavra desconhecida: mais duas leituras têm de concordar
        if (r0 && (r0.altura_letra < 9 || img.exigente || so || decidir(ls).certeza === "media")) await mais();
        const d = ls.length ? decidir(r0.cerquilha ? ls.map((l) => ({ ...l, texto: l.texto.replace(/^\s*[#8HB4&AfRtE](?=\s?\d{2,})/, "#") })) : ls) : { texto: null, certeza: "vazio", opcoes: [] };
        const firme = d.iguais >= 5 && d.meio >= (/\d/.test(d.texto) ? 78 : 80) && r0.altura_letra >= 7;   // cinco leituras em tamanhos diferentes, todas iguais
        if (r0 && r0.altura_letra < 7 && d.certeza === "alta" && (/\d/.test(d.texto) || d.confianca < 88)) d.certeza = "media";                          // letra pequena demais: número não vale sem confirmar
        if (d.certeza === "alta" && !r0.cerquilha && r0.talvez && /^[8HB4&]\s?\d{4,}$/.test(d.texto)) { d.certeza = "media"; d.opcoes = [...new Set(["#" + d.texto.slice(1).trim(), ...d.opcoes])].slice(0, 4); }   // o primeiro sinal parece um "#"
        if (!firme && r0 && (img.exigente || r0.altura_letra < 9) && d.certeza === "alta" && d.confianca < 94 && semAcento(d.texto).split(/[^\p{L}]+/u).some((p) => p.length >= 4 && !PALAVRAS.has(p))) d.certeza = "media";   // foto, imagem pequena ou letra miúda, e palavra fora do vocabulário: confirma
        if (img.exigente && d.certeza === "alta" && (/^([01]\d|2[0-3])[0-5]\d$/.test(d.texto) || /^\d\d-\d\d$/.test(d.texto) || /^[OQDIl]$/.test(d.texto) || (!firme && d.confianca < 90 && /\d/.test(d.texto)))) d.certeza = "media";   // número em foto ou imagem pequena; horário que pode ter perdido os dois-pontos
        if (img.miuda && d.certeza === "alta" && /\d/.test(d.texto) && !(d.iguais >= 5 && d.meio >= 88)) d.certeza = "media";   // letra com menos de 6,5 pontos na imagem original
        if (d.certeza === "alta" && codigoAmbiguo(d.texto)) d.certeza = "media";
        if (d.certeza === "alta") { const outra = letraNoNumero(img, caixa, d.texto); if (outra) { d.certeza = "media"; d.opcoes = [outra, d.texto]; } }
        return { ...d, altura: r0 && Math.round(r0.altura_letra), tinta: r0 && r0.tinta }; })(); feito.set(k, p); return p;
    }
    return { ler, limpar: () => feito.clear() };
  }
  const api = { LEITURAS, recorte, decidir, formato, limpo, junto, negativo, codigoAmbiguo, letraNoNumero, parecidas, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.TextosD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
