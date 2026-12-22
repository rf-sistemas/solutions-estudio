// D8 · a Central do D4 @f977c0e DENTRO DO NAVEGADOR (laboratório da assinatura para o Galaxy Tab S9, sem servidor e sem Codespace).
// O que roda aqui é o código REAL do D4: a pts-hml (index.ts + o patch da rota + decisao-maestro.ts + decisao-tecnica.ts), empacotada
// sem mudança de lógica por montar-pagina.mjs. O ponto de partida é o retrato que gerar-retrato.mjs tira do laboratório do D8 com o
// piloto "aguardando o Renato". As mesmas trocas do laboratório do próprio D4
// (decisao-segura-d4/testes/apoio/ganchos.mjs e central.mjs) valem aqui: o supabase-js chama public.<rpc>(op, p) como service_role
// no banco (aqui, a réplica); o ajv vira um duplo; a sessão do Renato, a chave da passkey e o GitHub são fictícios e ficam na memória da página.
// Nada sai da página: nenhuma chamada de rede além dos próprios arquivos.
// O banco: a página privada do Claude não deixa a página baixar nada de outros sites, então o Postgres em WebAssembly (PGlite)
// não carrega lá. As regras do SQL do D4 que a assinatura usa rodam numa réplica em JavaScript (banco-js.mjs), partindo do
// estado que extrair-estado.mjs lê do retrato com o próprio SQL do D4, e conferida contra o Postgres real (sombra-banco.mjs).
import { criarBancoJs } from "./banco-js.mjs";
import { LAB } from "./ambiente-navegador.mjs";
import "pts-hml-d4";   // a pts-hml do D4 @f977c0e (index.ts + patch), montada por montar-pagina.mjs

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hexAleatorio = (n) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map((x) => x.toString(16).padStart(2, "0")).join("");

/** sobe o banco (réplica em JavaScript, a partir do estado do retrato) e devolve a porta da Central */
export async function iniciarCentral({ estado, github, config, aviso = () => {} }) {
  aviso("Carregando a Central do D4…");
  const banco = criarBancoJs(estado);
  LAB.rpc = (n, op, p) => banco.rpc(n, op, p);   // uma chamada por vez; cada uma é uma transação (erro desfaz)

  // GitHub fictício: ramos e arquivos dos repositórios git do laboratório do D8 (retrato), e a junção SIMULADA ao main
  const gh = { repos: structuredClone(github.repos), apelidos: github.apelidos, noMain: new Set(), leituras: 0 };
  for (const r of Object.values(gh.repos)) for (const [c, b] of Object.entries(r.bases)) if (b === c) gh.noMain.add(c);
  LAB.github = {
    ponta(repo, ramo) { const r = gh.repos[repo]; if (!r) return null; const nome = gh.apelidos[`${repo}|${ramo}`] ?? ramo; return r.ramos[nome] ?? null; },
    base(repo, commit) { const r = gh.repos[repo]; if (!r) return null; return gh.noMain.has(commit) ? commit : r.bases[commit] ?? null; },
    arquivo(repo, ref, caminho) { const r = gh.repos[repo]; const b = r?.arquivos[`${ref}/${caminho}`]; return b === undefined ? null : b64(b); },
  };
  LAB.chave = config.chave;
  /** junção simulada: o commit entra no main por um commit de junção (sha fictício), com os arquivos do próprio commit */
  const juntar = (repo, commit) => {
    const r = gh.repos[repo], main = hexAleatorio(40);
    for (const [k, v] of Object.entries(r.arquivos)) if (k.startsWith(commit + "/")) r.arquivos[main + k.slice(40)] = v;
    gh.noMain.add(commit); r.ramos.main = main; r.bases[main] = main; return main;
  };

  const pede = async (rota, corpo, metodo = "POST") => {
    const q = new Request("http://central.laboratorio/pts-hml/pts/v1/" + rota, { method: metodo, headers: { authorization: "Bearer renato", "content-type": "application/json" }, ...(metodo === "POST" ? { body: JSON.stringify(corpo ?? {}) } : {}) });
    const r = await LAB.porta(q), t = await r.text(); let j = {}; try { j = JSON.parse(t || "{}"); } catch { j = { erro: t }; }
    return { status: r.status, corpo: j };
  };
  aviso("");
  return { pede, juntar, gh, banco, LAB };
}
