// Solutions Estúdio · conta.js — perfil, troca de senha e recuperação de senha (TSK-20261217-NZ1PNT, 17/12/2026).
// Usado por index.html, homologacao.html e redefinir.html. Só fala com o Supabase Auth DA PRÓPRIA CONTA, com a chave pública (anon):
// nunca service_role, nunca rota de administração, nunca SQL em auth.users. Não grava senha nem token em log, console ou URL.
// Recuperação: fluxo PKCE do SDK oficial (supabase-js 2.120.0 travado + SRI): o link do e-mail traz um código de uso único que só
// vale no MESMO navegador que pediu (o "verificador" fica aqui). A troca de senha pede a senha atual (reautenticação).
(function () {
  "use strict";
  const URL_AUTH = "https://lxotkjkthjviuectamtl.supabase.co";
  const ANON = "sb_publishable_GOpc6jCN9Q97U_Pg1zifwA_dfcphcyc";            // chave PÚBLICA (a mesma das telas)
  const SDK = { src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js",
    integrity: "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV" };
  const ORIGEM = "https://rf-sistemas.github.io";
  const REDEFINIR = ORIGEM + "/solutions-estudio/redefinir.html";
  const CHAVE_PKCE = "sol-recuperacao";   // só o verificador do PKCE (a sessão curta da redefinição fica SÓ na memória da página)
  const CHAVE_PEDIDO = "sol-recuperacao-pedido-em";   // NZ1PNT delta S-4: hora do pedido; o verificador vence em 1 h
  const VALIDADE_VERIFICADOR_MS = 60 * 60 * 1000;
  const COMUNS = ["123456789012", "senha1234567", "solutions123", "rflogistica1", "qwertyuiop12", "estudio12345", "abc123456789", "password1234"];

  const bytes = (s) => new TextEncoder().encode(String(s || "")).length;
  // Correção do erro da SOL v2 (7789ef5): USUÁRIO ≠ E-MAIL. O usuário ("renato.couto") é o id de decisão; o e-mail é a caixa real.
  // Só quem tem caixa diferente do usuário entra aqui. Quem não está na lista continua <usuario>@rflogistica.com.br.
  const USUARIOS = Object.freeze({ "renato.couto": "comercial@rflogistica.com.br" });
  // C7 (parecer D3 909f273): SEM transição — o e-mail fabricado da SOL v2 não é mais tentado (T-1, T-3).
  const emailDo = (u) => { u = String(u || "").trim().toLowerCase(); return u.includes("@") ? u : (USUARIOS[u] || u + "@rflogistica.com.br"); };
  const usuarioDe = (email, meta) => { const e = String(email || "").trim().toLowerCase();
    if (meta && typeof meta.usuario === "string" && meta.usuario) return meta.usuario;
    const k = Object.keys(USUARIOS).find((x) => USUARIOS[x] === e); return k || e.split("@")[0]; };

  /** Regras de força (as mesmas na troca e na redefinição). Devolve a lista do que falta; vazia = senha aceita aqui. */
  function regras(nova, { usuario = "", atual = null } = {}) {
    const f = []; const s = String(nova || "");
    if (s.length < 12) f.push("pelo menos 12 caracteres");
    if (bytes(s) > 72) f.push("no máximo 72 bytes (letra acentuada ou símbolo conta 2 ou mais)");   // S-5: o limite do Auth é em bytes
    if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) f.push("letras e números");
    if (/^(.)\1+$/.test(s)) f.push("não pode ser um caractere repetido");
    // o usuário inteiro e cada parte dele com 4+ letras (renato.couto → "renatocouto", "renato", "couto")
    const lu = String(usuario || "").toLowerCase(), sn = s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const partes = [lu.replace(/[^a-z0-9]/g, ""), ...lu.split(/[^a-z0-9]+/)].filter((x) => x.length >= 4);
    if (partes.some((x) => sn.includes(x))) f.push("não pode conter o seu usuário");
    if (COMUNS.includes(s.toLowerCase())) f.push("é uma senha comum demais");
    if (atual != null && s === atual) f.push("tem de ser diferente da senha atual");
    return f;
  }
  function forca(s) { s = String(s || ""); let p = 0; if (s.length >= 12) p++; if (s.length >= 16) p++; if (/[a-z]/.test(s) && /[A-Z]/.test(s)) p++; if (/\d/.test(s)) p++; if (/[^A-Za-z0-9]/.test(s)) p++;
    return p <= 2 ? { nivel: 1, nome: "fraca" } : p <= 3 ? { nivel: 2, nome: "média" } : { nivel: 3, nome: "forte" }; }

  /** Mensagem clara para cada erro do Supabase Auth (sem repetir senha nem token). */
  function erroAuth(status, j) {
    const c = j?.error_code || j?.code || "", m = String(j?.msg || j?.error_description || j?.message || "");
    if (status === 0) return "Sem conexão com o servidor. Confira a internet e tente de novo — nada foi alterado.";
    if (c === "invalid_credentials" || (status === 400 && /invalid login/i.test(m))) return "A senha atual não confere.";
    if (c === "same_password") return "A nova senha tem de ser diferente da atual.";
    if (c === "weak_password") return "O servidor recusou a senha por ser fraca" + (j?.weak_password?.reasons?.length ? " (" + j.weak_password.reasons.join(", ") + ")" : "") + ".";
    if (c === "reauthentication_needed" || c === "reauthentication_not_valid") return "O servidor pediu nova confirmação de identidade. Saia, entre de novo e repita a troca.";
    if (c === "otp_expired" || c === "flow_state_expired") return "O link de recuperação venceu. Peça outro em “Esqueci minha senha”.";
    if (c === "flow_state_not_found" || c === "bad_code_verifier" || /code verifier/i.test(m)) return "Este link já foi usado ou foi aberto em outro navegador. Peça outro e abra no mesmo aparelho e navegador em que pediu.";
    if (status === 429 || c === "over_email_send_rate_limit" || c === "over_request_rate_limit") return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    if (status === 401 || status === 403) return "Sessão vencida. Entre de novo.";
    return "Não foi possível concluir (código " + (c || status) + ").";
  }
  async function chamar(caminho, { metodo = "POST", token = null, corpo } = {}) {
    let r;
    try { r = await fetch(URL_AUTH + "/auth/v1/" + caminho, { method: metodo, headers: { apikey: ANON, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo) }); }
    catch (_) { return { status: 0, j: {} }; }
    return { status: r.status, j: await r.json().catch(() => ({})) };
  }

  /** OAUTH-1 (21/12/2026): "encerrar as outras sessões" NÃO usa mais o logout scope=others do Auth, que apagava também a sessão OAuth
   *  do ChatGPT (conector da Joana) e quebrava a renovação (refresh_token_not_found). A função do banco encerra só as outras sessões de
   *  NAVEGADOR da conta; a atual e os aplicativos conectados ficam. Se ela falhar, nada é encerrado (sem recair no scope=others). */
  async function encerrarOutrasNoServidor(token) {
    if (!token) return false;
    let r; try { r = await fetch(URL_AUTH + "/rest/v1/rpc/sol_encerrar_outras_sessoes", { method: "POST",
      headers: { apikey: ANON, "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ p: {} }) }); }
    catch (_) { return false; }
    if (r.status !== 200) return false;
    const j = await r.json().catch(() => ({})); return j?.ok === true;
  }

  /** Login com senha pelo USUÁRIO: UMA tentativa, no e-mail real do mapa. Devolve { status, j } como o /token.
   *  Nunca guarda nem registra a senha. (C7: a 2ª tentativa no e-mail fabricado foi retirada.) */
  async function entrarComSenha(usuario, senha) {
    return chamar("token?grant_type=password", { corpo: { email: emailDo(usuario), password: senha } });
  }
  /** Troca da própria senha: reautentica com a senha atual (sessão nova) e só então troca. Opcional: encerrar as OUTRAS sessões.
   *  S-3 (delta D3): a sessão em uso antes da troca (`tokenAtual`) é encerrada no servidor — a tela passa a usar a sessão nova, e a
   *  antiga não fica órfã com o refresh token vivo. Com "encerrar as outras", a função do banco já a inclui (OAUTH-1). */
  async function trocarSenha({ email, atual, nova, encerrarOutras = false, tokenAtual = null, usuarioMeta = null }) {
    const faltas = regras(nova, { usuario: usuarioDe(email, usuarioMeta), atual });
    if (faltas.length) return { ok: false, erro: "A nova senha precisa de: " + faltas.join("; ") + "." };
    const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } });
    if (re.status !== 200 || !re.j?.access_token) return { ok: false, erro: erroAuth(re.status, re.j) };
    if (String(re.j.user?.email || "").toLowerCase() !== String(email).toLowerCase()) return { ok: false, erro: "A conta reautenticada não é a desta sessão. Nada foi alterado." };
    const up = await chamar("user", { metodo: "PUT", token: re.j.access_token, corpo: { password: nova } });
    if (up.status !== 200) return { ok: false, erro: erroAuth(up.status, up.j) };
    let outras = null, anterior = null;
    if (encerrarOutras) { outras = await encerrarOutrasNoServidor(re.j.access_token); anterior = tokenAtual ? outras : null; }   // OAUTH-1: a anterior é sessão de navegador, cai junto
    else if (tokenAtual && tokenAtual !== re.j.access_token) { const lo = await chamar("logout?scope=local", { token: tokenAtual }); anterior = lo.status === 204 || lo.status === 200 || lo.status === 401; }
    return { ok: true, sessao: re.j, outrasEncerradas: outras, anteriorEncerrada: anterior };
  }

  // ---- SDK (só para a recuperação): carregado sob demanda, versão travada e com integridade ----
  let sdkPromessa = null;
  function sdk() {
    if (window.supabase?.createClient) return Promise.resolve(window.supabase);
    if (!sdkPromessa) sdkPromessa = new Promise((ok, falha) => {
      const s = document.createElement("script"); s.src = SDK.src; s.integrity = SDK.integrity; s.crossOrigin = "anonymous";
      s.onload = () => (window.supabase?.createClient ? ok(window.supabase) : falha(new Error("SDK"))); s.onerror = () => { sdkPromessa = null; falha(new Error("SDK")); };
      document.head.appendChild(s);
    });
    return sdkPromessa;
  }
  // S-1 (delta D3): armazenamento dividido — só o verificador do PKCE vai ao localStorage (precisa sobreviver até o link do e-mail);
  // a sessão curta da redefinição fica na memória da página e some ao fechar.
  const memoria = {};
  const ehVerificador = (k) => String(k).endsWith("-code-verifier");
  const armazenamento = {
    getItem: (k) => { if (!ehVerificador(k)) return Object.prototype.hasOwnProperty.call(memoria, k) ? memoria[k] : null; try { return localStorage.getItem(k); } catch (_) { return null; } },
    setItem: (k, v) => { if (!ehVerificador(k)) { memoria[k] = v; return; } try { localStorage.setItem(k, v); localStorage.setItem(CHAVE_PEDIDO, String(Date.now())); } catch (_) {} },
    removeItem: (k) => { delete memoria[k]; try { localStorage.removeItem(k); } catch (_) {} },
  };
  async function cliente() {
    const S = await sdk();
    return S.createClient(URL_AUTH, ANON, { auth: { flowType: "pkce", storageKey: CHAVE_PKCE, storage: armazenamento, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
  }

  /** "Esqueci minha senha": resposta NEUTRA (não diz se a conta existe). Só erro de rede e excesso de tentativas aparecem. */
  async function pedirRecuperacao(usuario) {
    const email = emailDo(usuario);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, erro: "Informe o seu usuário." };
    let c; try { c = await cliente(); } catch (_) { return { ok: false, erro: "Não consegui carregar o módulo de recuperação (sem conexão?). Tente de novo." }; }
    let e = null; try { ({ error: e } = await c.auth.resetPasswordForEmail(email, { redirectTo: REDEFINIR })); } catch (x) { e = { status: 0 }; }
    if (e && (e.status === 0 || e.status === 429 || e.code === "over_email_send_rate_limit")) return { ok: false, erro: erroAuth(e.status || 0, { error_code: e.code }) };
    return { ok: true, aviso: "Se o usuário existir, enviamos um link para o e-mail cadastrado. Ele vale uma vez, por até 1 hora, e só neste aparelho e navegador. Se não chegar em 10 minutos, peça a redefinição assistida ao administrador." };
  }

  /** Lê a URL de retorno: só aceita ?code=<uuid> (PKCE) ou o erro do Auth. Apaga tudo da barra de endereço na hora. */
  function lerRetorno(loc = location) {
    const q = new URLSearchParams(loc.search), h = new URLSearchParams(String(loc.hash || "").replace(/^#/, ""));
    const r = { code: null, erro: null };
    const erro = q.get("error_code") || h.get("error_code") || q.get("error") || h.get("error");
    if (erro) r.erro = String(erro).slice(0, 60);
    else if (h.get("access_token")) r.erro = "fluxo_implicito";   // link no formato antigo: não usamos token na URL
    else { const code = q.get("code"); if (code && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)) r.code = code; else if (code) r.erro = "codigo_invalido"; }
    try { history.replaceState(null, "", loc.pathname); } catch (_) {}
    return r;
  }
  /** Apaga do localStorage todos os verificadores e a hora do pedido. */
  function limparVerificadores() { try { Object.keys(localStorage).filter((k) => k.startsWith(CHAVE_PKCE)).forEach((k) => localStorage.removeItem(k)); } catch (_) {} }
  /** Apaga os verificadores, a hora do pedido e a sessão em memória. */
  function limparRecuperacao() { Object.keys(memoria).forEach((k) => delete memoria[k]); limparVerificadores(); }
  /** S-4: verificador de recuperação não concluída vence em 1 h (ou sem hora registrada). Roda ao carregar qualquer tela. */
  function limparVencida(agora = Date.now()) {
    try {
      const tem = Object.keys(localStorage).some((k) => k.startsWith(CHAVE_PKCE) && k !== CHAVE_PEDIDO);
      const em = Number(localStorage.getItem(CHAVE_PEDIDO) || 0);
      if ((tem || em) && (!em || agora - em > VALIDADE_VERIFICADOR_MS)) { limparRecuperacao(); return true; }
    } catch (_) {}
    return false;
  }
  /** S-4: login com senha deu certo → a recuperação pendente deixa de fazer sentido; apaga o verificador. */
  function aoEntrar() { limparRecuperacao(); }

  // ---- redefinição em dois passos (S-1): abrir o link troca o código JÁ, e só então o formulário aparece com TODAS as regras
  // (inclusive "sem o seu usuário"), sem queimar o link por uma regra que o usuário não podia ver.
  let ativo = null;   // { c: cliente, email, usuario } — só em memória
  async function abrirLink(code) {
    let c; try { c = await cliente(); } catch (_) { limparRecuperacao(); return { ok: false, erro: erroAuth(0, {}) }; }
    let data, error;
    try { ({ data, error } = await c.auth.exchangeCodeForSession(code)); } catch (_) { error = { status: 0 }; }
    limparVerificadores();   // uso único: já foi (o SDK guarda um verificador por pedido; todos saem)
    if (error || !data?.session) { limparRecuperacao(); return { ok: false, erro: erroAuth(error?.status ?? 400, { error_code: error?.code, msg: error?.message }) }; }
    const email = data.session.user?.email || "";
    ativo = { c, email, usuario: usuarioDe(email, data.session.user?.user_metadata) };
    return { ok: true, email, usuario: ativo.usuario };
  }
  /** Grava a senha nova com a sessão em memória. Regras conferidas ANTES (o link continua aberto para corrigir).
   *  S-2: encerrarOutras (padrão: sim, sujeito ao aceite do Renato) derruba as outras sessões da conta antes de sair. */
  async function salvarNova(nova, { encerrarOutras = true } = {}) {
    if (!ativo) return { ok: false, erro: "Abra esta página pelo link que chegou no seu e-mail.", fim: true };
    const faltas = regras(nova, { usuario: ativo.usuario });
    if (faltas.length) return { ok: false, erro: "A nova senha precisa de: " + faltas.join("; ") + "." };
    const { c } = ativo;
    let e2 = null; try { ({ error: e2 } = await c.auth.updateUser({ password: nova })); } catch (_) { e2 = { status: 0 }; }
    if (e2) {
      const fim = !(e2.status === 0 || e2.code === "same_password" || e2.code === "weak_password");
      if (fim) await descartar();
      return { ok: false, erro: erroAuth(e2.status ?? 400, { error_code: e2.code, msg: e2.message }), fim };
    }
    let outras = null;
    if (encerrarOutras) { let tk = null; try { tk = (await c.auth.getSession()).data?.session?.access_token || null; } catch (_) { tk = null; } outras = await encerrarOutrasNoServidor(tk); }   // OAUTH-1
    const usuario = ativo.usuario; await descartar();
    return { ok: true, usuario, outrasEncerradas: outras };
  }
  /** Fecha a sessão curta (scope=local) e apaga tudo. Chamado ao concluir, em erro definitivo e ao sair da página. */
  async function descartar() {
    const a = ativo; ativo = null;
    if (a) await a.c.auth.signOut({ scope: "local" }).catch(() => {});
    limparRecuperacao();
  }
  /** Se o Auth devolver o código na página inicial (URL de retorno não cadastrada), leva para a redefinição. */
  function encaminharRetorno(loc = location) {
    const q = new URLSearchParams(loc.search);
    if (q.has("code") || q.has("error_code") || /type=recovery/.test(loc.hash || "")) { loc.replace("redefinir.html" + loc.search + loc.hash); return true; }
    return false;
  }

  try { limparVencida(); } catch (_) {}   // S-4: ao carregar qualquer tela
  window.SolConta = { emailDo, usuarioDe, entrarComSenha, USUARIOS, bytes, regras, forca, erroAuth, trocarSenha, pedirRecuperacao, lerRetorno, abrirLink, salvarNova, descartar,
    limparVencida, aoEntrar, encaminharRetorno, _interno: { REDEFINIR, SDK, CHAVE_PKCE, CHAVE_PEDIDO, VALIDADE_VERIFICADOR_MS } };
})();
