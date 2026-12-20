/* Laboratório do canal da Joana (Demanda nº 20 · integração do canal da Joana · D8). Dados 100% fictícios.
 * Liga as pessoas e os projetos da versão integrada (dados-10.js) ao banco v4 do D4 num Postgres DESCARTÁVEL:
 *  - cada pessoa ganha um uuid de login FICTÍCIO (no real: o id do auth do Supabase, conferido pelo anfitrião da rota);
 *  - o projeto "teste" (do próprio D4, "Projeto interno de teste (fictício)") entra na tela, porque na homologação o PTS só
 *    aceita tarefas dos projetos teste, sol e iap: é nele que o percurso inteiro (até a entrega do Maestro) acontece;
 *  - os 10 projetos fictícios também entram no banco: neles o pedido, a conversa e o acompanhamento funcionam, mas o
 *    encaminhamento ao Maestro é recusado pelo próprio D4 (regra da homologação, mantida).
 */
(function (raiz) {
  "use strict";
  const noNode = typeof module !== "undefined" && module.exports;
  const D = noNode ? require("../dados-10.js") : raiz.Dados10;
  const UUID = (n) => "00000000-0000-4d08-8000-" + String(n).padStart(12, "0");   // faixa só do laboratório do D8
  const PESSOAS = { renato: UUID(100) };
  D.SEMENTE.usuarios.filter((u) => u.id !== "renato").forEach((u, i) => { PESSOAS[u.id] = UUID(i + 1); });
  const PROJETO_TESTE = { id: "teste", sigla: "TS", codigo: "TST", nome: "Projeto interno de teste (fictício)", cor: "#334155", sub: "projeto de teste do D4", teto_acionamentos: 12 };
  // no projeto teste: Renato é o dono; Ana, Bruno e Carla (fictícios) desenvolvem — os demais só nos próprios projetos
  const NO_TESTE = [["renato", "dono"], ["func01", "desenvolvimento"], ["func02", "desenvolvimento"], ["func03", "desenvolvimento"]];

  /** acrescenta o projeto teste à semente da tela (só no modo ?canal=d4; o servidor simulado usa outra chave de armazenamento) */
  function ampliarSemente(S) {
    if (S.projetos.some((p) => p.id === "teste")) return S;
    S.projetos.push({ ...PROJETO_TESTE });
    NO_TESTE.forEach(([usuario, papel]) => S.permissoes.push({ usuario, projeto: "teste", papel }));
    S.agentes.forEach((a) => { if (a.id !== "dev-b") a.projetos.push("teste"); });
    return S;
  }

  /** SQL da semente do laboratório (logins, projetos, cadastro individual e ciência — tudo pelas operações do próprio D4) */
  // v4 (B-1): o cadastro só vale com passkey. No laboratório, a passkey é a FICTÍCIA de teste do D4 (testes/apoio/assinar.mjs @9835cf8,
  // derivada de uma frase pública, sem valor real). Esta é a chave PÚBLICA dela, que a rota confere no laboratório (C14 confere com a do D4).
  // Na instalação real a rota confere com CHAVE_RENATO (motor/guarda-motor.ts), e o cadastro é assinado pelo Renato na tela do D4.
  const CHAVE_LABORATORIO = Object.freeze({ credencial: "credencial-de-teste-d4",
    spki: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE6JKCRTpeYW6MwXf7v43iwp64R3ZRa-Ss3j3ii2-Q4fhB8n41Oxx9KHUpwrvz0Tmh7FvyjOOt7yTT25LcbZJfpg",
    rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io" });

  /** assinar = { pAcesso, pCiencia } de testes/apoio/assinar.mjs do D4 (Node; passkey fictícia) */
  function sqlSemente(assinar) {
    if (!assinar || typeof assinar.pAcesso !== "function") throw new Error("sqlSemente: passe { pAcesso, pCiencia } do D4 (cadastro assinado, v4)");
    const j = (o) => { const t = JSON.stringify(o); if (t.includes("$j$")) throw new Error("$j$ no conteúdo"); return "$j$" + t + "$j$::jsonb"; };
    const q = (t) => "'" + String(t).replace(/'/g, "''") + "'";
    const linhas = ["-- Semente FICTÍCIA do laboratório do D8 (gerada de dados-10.js). Só no Postgres descartável."];
    for (const u of D.SEMENTE.usuarios) linhas.push(`insert into auth.users (id, email) values (${q(PESSOAS[u.id])}, ${q(u.id + "@laboratorio.invalid")}) on conflict do nothing;`);
    for (const p of D.SEMENTE.projetos)
      linhas.push(`insert into public.projetos (id, sigla, nome, codigo, cor, repo, ativo) values (${q(p.id)}, ${q(p.sigla)}, ${q(p.nome)}, ${q(p.codigo)}, ${q(p.cor)}, 'exemplo/' || ${q(p.id)}, true) on conflict (id) do nothing;`);
    const acessos = D.SEMENTE.permissoes.map((x) => [x.usuario, x.projeto, x.papel]).concat(NO_TESTE.map(([u, p]) => [u, "teste", p]));
    for (const [u, projeto, papel] of acessos)
      linhas.push(`select public.estudio_joana('autorizar_acesso', ${j(assinar.pAcesso(projeto, PESSOAS[u], papel))});`);
    for (const p of ["teste", ...D.SEMENTE.projetos.map((x) => x.id)]) linhas.push(`select public.estudio_joana('registrar_ciencia', ${j(assinar.pCiencia(p))});`);
    return linhas.join("\n") + "\n";
  }

  const API = { CHAVE_LABORATORIO, PESSOAS, PROJETO_TESTE, NO_TESTE, ampliarSemente, sqlSemente, uuidDe: (u) => PESSOAS[u] || null, pessoaDoUuid: (id) => Object.keys(PESSOAS).find((k) => PESSOAS[k] === id) || null };
  if (noNode) module.exports = API; else raiz.PessoasLaboratorio = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
