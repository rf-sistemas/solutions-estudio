/* D8 · 23/12/2026 — PORTA da coordenação automática (coordenacao-estudio/CONTRATO-D8.md), DESLIGADA por padrão.
 * Liga a tela ao que já existe: a rota do Estúdio (estudio-joana, D4), a Central (pts-hml) e a passkey do Renato. Não desenha nada, não guarda nada
 * no aparelho e não conhece regra nenhuma da coordenação: quem decide é o servidor.
 * Desligada (data-ligado diferente de "1"), window.COORDENACAO_PORTA não existe: a tela não aparece e não há chamada nenhuma.
 *   data-ligado="1"            liga (decisão do Renato, depois de o servidor estar instalado)
 *   data-pessoas="a,b"         quem pode decidir na tela; o servidor confere de novo, pelo login e pela passkey
 *   data-rp="dominio"          domínio em que a passkey foi cadastrada
 * Usa do Estúdio (script clássico da página): sessao, FUNC e CONFIG.anon. */
(function () {
  "use strict";
  const S = document.currentScript; if (!S || S.dataset.ligado !== "1" || window.COORDENACAO_PORTA) return;
  const PESSOAS = (S.dataset.pessoas || "").split(",").map((x) => x.trim()).filter(Boolean), RP = S.dataset.rp || location.hostname;
  const ESPERA_MS = 20000, VALE_MS = 120000, ESTUDIO = S.dataset.rota || "estudio-joana", CENTRAL = "pts-hml";
  // só estas rotas passam por aqui
  const ROTAS = { estudio: /^\/estudio\/v1\/pedidos\/DEM-\d{8}-[0-9A-Z]{8}(\/ordens(\/(autorizar|complementar|recusar|suspender|interromper))?|\?desde=\d{1,15})$/, central: /^\/pts\/v1\/(maestro\/(situacao\?tarefa=[\w%-]+|retirada\/(apresentar|decisoes))|custodia\/situacao)$/ };
  const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const quem = () => { try { return SolConta.usuarioDe(sessao.user?.email, sessao.user?.user_metadata); } catch (_) { return null; } };

  /** resposta HTTP nunca vira exceção; só a falta de resposta rejeita. Não repete sozinha. */
  async function chamar(via, funcao, metodo, caminho, corpo) {
    if (!ROTAS[via].test(caminho)) throw new Error("rota fora da porta da coordenação");
    const token = sessao?.access_token; if (!token) return { status: 401, corpo: { erro: "sem login" } };
    const r = await fetch(FUNC + "/" + funcao + caminho, { method: metodo, cache: "no-store", signal: AbortSignal.timeout(ESPERA_MS),
      headers: { apikey: CONFIG.anon, Authorization: "Bearer " + token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { status: r.status, corpo: await r.json().catch(() => ({ erro: "resposta ilegível" })) };
  }
  const estudio = (metodo, caminho, corpo) => chamar("estudio", ESTUDIO, metodo, caminho, corpo), central = (metodo, caminho, corpo) => chamar("central", CENTRAL, metodo, caminho, corpo);

  // a credencial fixada é pública; guardada só na memória da página, por pouco tempo e por login
  let fixada = null;
  async function lerPasskey() {
    const de = sessao?.access_token; if (fixada && fixada.de === de && Date.now() - fixada.em < VALE_MS) return fixada.credencial;
    let r; try { r = await central("GET", "/pts/v1/custodia/situacao"); } catch (_) { throw new Error("sem resposta da Central ao procurar a sua passkey"); }
    const c = r.status === 200 && r.corpo.fixada?.credencial; if (!c) throw new Error(r.status === 200 ? "cadastre e fixe a sua passkey no Painel de homologação" : r.corpo.erro || "a Central não informou a sua passkey");
    fixada = { de, em: Date.now(), credencial: c }; return c;
  }
  /** o desafio é o SHA-256 do texto recebido, sem mudança */
  async function assinar(texto, passkey) {
    if (passkey?.rp && passkey.rp !== RP) throw new Error("a passkey é de outro endereço");
    const credencial = passkey?.credencial ?? await lerPasskey();
    const a = await navigator.credentials.get({ publicKey: { challenge: await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)), rpId: RP, userVerification: "required", timeout: 60000, allowCredentials: [{ type: "public-key", id: deB64u(credencial) }] } });
    return { credencial: b64u(a.rawId), autenticador: b64u(a.response.authenticatorData), cliente: b64u(a.response.clientDataJSON), assinatura: b64u(a.response.signature) };
  }
  window.COORDENACAO_PORTA = Object.freeze({ estudio, central, assinar, get podeDecidir() { const q = quem(); return !!q && PESSOAS.includes(q); } });
  document.dispatchEvent(new Event("coordenacao:porta"));
})();
