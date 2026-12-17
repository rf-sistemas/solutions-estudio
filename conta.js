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
  const CHAVE_PKCE = "sol-recuperacao";   // só o verificador do PKCE e a sessão curta da redefinição; apagado ao concluir
  const COMUNS = ["123456789012", "senha1234567", "solutions123", "rflogistica1", "qwertyuiop12", "estudio12345", "abc123456789", "password1234"];

  const emailDo = (u) => { u = String(u || "").trim().toLowerCase(); return u.includes("@") ? u : u + "@rflogistica.com.br"; };
  const usuarioDe = (email) => String(email || "").split("@")[0];

  /** Regras de força (as mesmas na troca e na redefinição). Devolve a lista do que falta; vazia = senha aceita aqui. */
  function regras(nova, { usuario = "", atual = null } = {}) {
    const f = []; const s = String(nova || "");
    if (s.length < 12) f.push("pelo menos 12 caracteres");
    if (s.length > 72) f.push("no máximo 72 caracteres");
    if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) f.push("letras e números");
    if (/^(.)\1+$/.test(s)) f.push("não pode ser um caractere repetido");
    const u = String(usuario || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (u.length >= 4 && s.toLowerCase().replace(/[^a-z0-9]/g, "").includes(u)) f.push("não pode conter o seu usuário");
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

  /** Troca da própria senha: reautentica com a senha atual (sessão nova) e só então troca. Opcional: encerrar as OUTRAS sessões. */
  async function trocarSenha({ email, atual, nova, encerrarOutras = false }) {
    const faltas = regras(nova, { usuario: usuarioDe(email), atual });
    if (faltas.length) return { ok: false, erro: "A nova senha precisa de: " + faltas.join("; ") + "." };
    const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } });
    if (re.status !== 200 || !re.j?.access_token) return { ok: false, erro: erroAuth(re.status, re.j) };
    if (String(re.j.user?.email || "").toLowerCase() !== String(email).toLowerCase()) return { ok: false, erro: "A conta reautenticada não é a desta sessão. Nada foi alterado." };
    const up = await chamar("user", { metodo: "PUT", token: re.j.access_token, corpo: { password: nova } });
    if (up.status !== 200) return { ok: false, erro: erroAuth(up.status, up.j) };
    let outras = null;
    if (encerrarOutras) { const lo = await chamar("logout?scope=others", { token: re.j.access_token }); outras = lo.status === 204 || lo.status === 200; }
    return { ok: true, sessao: re.j, outrasEncerradas: outras };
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
  async function cliente() {
    const S = await sdk();
    return S.createClient(URL_AUTH, ANON, { auth: { flowType: "pkce", storageKey: CHAVE_PKCE, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
  }

  /** "Esqueci minha senha": resposta NEUTRA (não diz se a conta existe). Só erro de rede e excesso de tentativas aparecem. */
  async function pedirRecuperacao(usuario) {
    const email = emailDo(usuario);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, erro: "Informe o seu usuário." };
    let c; try { c = await cliente(); } catch (_) { return { ok: false, erro: "Não consegui carregar o módulo de recuperação (sem conexão?). Tente de novo." }; }
    let e = null; try { ({ error: e } = await c.auth.resetPasswordForEmail(email, { redirectTo: REDEFINIR })); } catch (x) { e = { status: 0 }; }
    if (e && (e.status === 0 || e.status === 429 || e.code === "over_email_send_rate_limit")) return { ok: false, erro: erroAuth(e.status || 0, { error_code: e.code }) };
    return { ok: true, aviso: "Se o usuário existir, enviamos um link para o e-mail cadastrado. Ele vale uma vez, por pouco tempo, e só neste aparelho e navegador. Se não chegar em 10 minutos, peça a redefinição assistida ao administrador." };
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
  /** Página de redefinição: troca o código (uso único) por uma sessão curta, grava a senha nova e encerra essa sessão. */
  function limparRecuperacao() { try { Object.keys(localStorage).filter((k) => k.startsWith(CHAVE_PKCE)).forEach((k) => localStorage.removeItem(k)); } catch (_) {} }
  async function redefinir(code, nova) {
    let c; try { c = await cliente(); } catch (_) { return { ok: false, erro: erroAuth(0, {}) }; }
    try {   // em TODA saída (deu certo, link vencido, usado ou de outro navegador) o verificador e a sessão curta são apagados
      const { data, error } = await c.auth.exchangeCodeForSession(code);
      if (error || !data?.session) return { ok: false, erro: erroAuth(error?.status || 400, { error_code: error?.code, msg: error?.message }) };
      const faltas = regras(nova, { usuario: usuarioDe(data.session.user?.email) });
      if (faltas.length) return { ok: false, erro: "A nova senha precisa de: " + faltas.join("; ") + ". Peça outro link." };
      const { error: e2 } = await c.auth.updateUser({ password: nova });
      if (e2) return { ok: false, erro: erroAuth(e2.status || 400, { error_code: e2.code, msg: e2.message }) };
      return { ok: true, usuario: usuarioDe(data.session.user?.email) };
    } finally { await c.auth.signOut({ scope: "local" }).catch(() => {}); limparRecuperacao(); }
  }
  /** Se o Auth devolver o código na página inicial (URL de retorno não cadastrada), leva para a redefinição. */
  function encaminharRetorno(loc = location) {
    const q = new URLSearchParams(loc.search);
    if (q.has("code") || q.has("error_code") || /type=recovery/.test(loc.hash || "")) { loc.replace("redefinir.html" + loc.search + loc.hash); return true; }
    return false;
  }

  window.SolConta = { emailDo, usuarioDe, regras, forca, erroAuth, trocarSenha, pedirRecuperacao, lerRetorno, redefinir, encaminharRetorno, _interno: { REDEFINIR, SDK, CHAVE_PKCE } };
})();
