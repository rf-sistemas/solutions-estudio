// Contraprova: cada mutação DESLIGA uma regra (registro-core.mjs ou m1/m1.mjs) numa cópia temporária; a suíte precisa falhar.
// Uso (da raiz do solutions-estudio): node registro-agentes/testes/contraprova.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.resolve(DIR, "..");
const MUT = [
  ["C01 escopo do Estúdio", 'if (!(r in repos)) return E(', 'if (false) return E('],
  ["C02 repositório proibido (executor)", 'if (r in proibidos) return E(', 'if (false) return E('],
  ["C03 prefixo de escrita", 'if (!(escopo.prefixos_de_escrita || []).some', 'if (false && !(escopo.prefixos_de_escrita || []).some'],
  ["C04 ramo protegido", 'if ((cfg.ramos_protegidos || []).some((q) => sobrepoe(p, q)))', 'if (false)'],
  ["C05 ramo claude/ exclusivo", 'if (p.startsWith("claude/") && !p.startsWith', 'if (false && !p.startsWith'],
  ["C06 impressão", 'if (d.impressao !== impressaoDe(d))', 'if (false)'],
  ["C07 chave privada", 'if (/PRIVATE/.test(', 'if (false && /PRIVATE/.test('],
  ["C08 faixa dos limites", 'if (!inteiro(L[k]) || L[k] < lo || L[k] > hi)', 'if (false)'],
  ["C09 max_janela ≤ teto", 'if (inteiro(L.max_janela) && inteiro(L.teto_24h) && L.max_janela > L.teto_24h)', 'if (false)'],
  ["C10 prova de alcance", 'if (a.situacao === "ativo" && escreve && !x.prova)', 'if (false)'],
  ["C11 proposto bloqueado", 'if (a.situacao !== "ativo" && L.bloqueado !== true)', 'if (false)'],
  ["C12 auditor sem executar", 'if (a.papel === "auditor" &&', 'if (false &&'],
  ["C13 seq do histórico", 'if (h.seq !== i + 1)', 'if (false)'],
  ["C14 histórico só cresce", 'if (ha.length < hb.length || hb.some(', 'if (false && hb.some('],
  ["C15 mudança exige evento", 'if (cond && !novas.some((h) => acoes.includes(h.acao)))', 'if (false)'],
  ["C16 identidade encerrada não volta", 'if (["substituida", "revogada"].includes(db.estado) && da.estado !== db.estado)', 'if (false)'],
  ["C17 revogado não volta", 'if (b.situacao === "revogado" && a.situacao !== "revogado")', 'if (false)'],
  ["C18 unicidade no conjunto", 'if (por.m.has(k)) e.push(', 'if (false) e.push('],
  ["C19 proposto fora da Central", 'if (a.situacao === "proposto") continue; // proposto não entra', '// mutado'],
  ["C20 campo desconhecido", 'if (!permitidas.includes(k) && !k.startsWith("_"))', 'if (false)'],
  // entrega 2
  ["C21 estado observado exige data", 'else if (!RE_ISO.test(x.conferido_em || ""))', 'else if (false)'],
  ["C22 desconhecido vence verdadeiro", 'vals.includes(DESCONHECIDO) ? DESCONHECIDO : true', 'true'],
  ["C23 habilitado exige configurado", 'if (c.configurado !== true) E(`${on}: habilitado sem', 'if (false) E(`${on}: habilitado sem'],
  ["C24 configurado exige declaração completa", 'if (c.configurado === true && !completo)', 'if (false)'],
  ["C25 D3-CHAVE/1 no formato spki-sha256-64", 'if (fmt !== "spki-sha256-64") E(', 'if (false) E('],
  ["C26 D3-CHAVE/1 só para o D3", 'if (a.emissor_pts !== "d3-hml" || a.id !== "desenvolvedor-3")', 'if (false)'],
  ["C27 repositório de canal sem escrita de trabalho", 'if (x.uso === "canal" && (x.escrita_ramos || []).length)', 'if (false)'],
  ["C28 ALCANCE só de trabalho", 'x.prova && x.uso === "trabalho"', 'x.prova'],
  ["C29 revogado com canal comprovadamente desligado", 'c?.habilitado?.valor !== false', 'c?.habilitado?.valor === true'],
  ["C30 allowed_signers só autoridade do registro", '(d.autoridade ?? "registro") === "registro"', 'true'],
  ["C31 papel a_definir só proposto", 'if (a.papel === "a_definir" && a.situacao !== "proposto")', 'if (false)'],
  ["C32 versão do formato exige evento", 'if (b.versao !== a.versao && !novas.some', 'if (false && !novas.some'],
  ["C33 M1: divergência dá código 1", 'rel.codigo = !v.ok || divergencias.length ? 1', 'rel.codigo = !v.ok ? 1', "m1/m1.mjs"],
  ["C34 M1: novidade de divergência", 'novas_divergencias: [...agoraD].filter((x) => !antD.has(x))', 'novas_divergencias: []', "m1/m1.mjs"],
  ["C35 acionamento: janela entra na conta", 'e3(c.configurado === true, c.habilitado?.valor ?? DESCONHECIDO, jan, bloqueio, hml, op ? op.valor : true)', 'e3(c.configurado === true, c.habilitado?.valor ?? DESCONHECIDO, bloqueio, hml, op ? op.valor : true)'],   // reapontada em 22/12 (operação no e3)
  // entrega 3
  ["C36 d3c1 ativa exige presença lida no HML", 'if (d.estado === "ativa" && h !== "presente")', 'if (false)'],
  ["C37 pendente com chave no HML = desatualizado", 'if (d.estado === "pendente" && h === "presente")', 'if (false)'],
  ["C38 acionamento: presença da chave no HML entra na conta", 'jan, bloqueio, hml, op ? op.valor : true), motivos = [', 'jan, bloqueio, op ? op.valor : true), motivos = ['],   // reapontada em 22/12
  ["C39 revisor sem executar", 'if (a.papel === "revisor" && todosTipos.includes("executar"))', 'if (false)'],
  ["C40 independência do revisor/auditor", 'if (sobrepoe(p, q)) e.push(`independência', 'if (false) e.push(`independência'],
  ["C41 proposto sem política no HML", 'if (a.situacao === "proposto" && P("politica") === "presente")', 'if (false)'],
  ["C42 sem_informacao ≠ ausente (comparar)", 'if (reg === R.DESCONHECIDO) item(rot, "sem_informacao", { hml: h, registro: "desconhecido" });', 'if (false) item(rot, "sem_informacao", { hml: h, registro: "desconhecido" });', "registro.mjs"],
  ["C43 alcance: identidade precisa existir", 'else for (const n of x.identidades) if (!ids.some(', 'else for (const n of x.identidades) if (false && !ids.some('],
  ["C44 alcance: repetição só com identidades disjuntas", 'if (!quem || !v || quem.some((n) => v.includes(n))) { E(', 'if (false) { E('],
  ["C45 ALCANCE do roteamento só da rotina", 'x.uso === "trabalho" && daRotina(x)', 'x.uso === "trabalho"'],
  ["C46 presença exige leitura datada", 'else if (!RE_ISO.test(x.conferido_em || "")) e.push(`${on}: ${x.valor} exige', 'else if (false) e.push(`${on}: ${x.valor} exige'],
  ["C47 chave do HML fora do registro", 'for (const id of ultimo.keys()) if (!idsD3.some', 'for (const id of ultimo.keys()) if (false && !idsD3.some', "registro.mjs"],
  ["C48 M1: sem informação vira desconhecido", 'if (x.situacao === "sem_informacao") desconhecidos.push', 'if (false) desconhecidos.push', "m1/m1.mjs"],
  ["C49 consumo: público não custa", 'const custo_usd = publico ? 0 :', 'const custo_usd = ', "m1/consumo.mjs"],
  ["C50 alcance_negado por identidade", '(vistosPor.get(x.repositorio) || []).some((v) => !qn || !v || qn.some((n) => v.includes(n)))', 'false'],
  // entrega 4 (C-1 a C-8 do parecer D3 66a4c42)
  ["C51 base inexistente = erro", 'try { git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`); } catch { throw new Error(`base inexistente: ${ref}`); }', '', "registro.mjs"],
  ["C52 cadeia commit a commit", 'for (const m of R.compararComBase(carregarBase(`${c}^`, raiz), carregarBase(c, raiz), passoCtx))', 'for (const m of [])', "registro.mjs"],
  ["C53 data posterior ao commit", 'if (!antes.has(d) && Date.parse(d) > tempo)', 'if (false)'],
  // entrega 5: a âncora vem da raiz de confiança e a cadeia parte sempre dela; a --base é conferida contra ela e contra o HEAD
  ["C54 âncora fecha o passado", 'try { git("merge-base", "--is-ancestor", ancora.commit, base); } catch {', 'try { } catch {', "registro.mjs"],
  ["C55 base ancestral do HEAD", 'try { git("merge-base", "--is-ancestor", base, "HEAD"); } catch { throw new Error(`base ${base} não é ancestral do HEAD (ramo reescrito?)`); } }\n      try { git("merge-base", "--is-ancestor", ref, "HEAD"); } catch {', '}\n      try { } catch {', "registro.mjs"],
  ["C56 ampliação exige autorização", 'if (m) e.push(`${id}: ampliação sem autorização verificável', 'if (false) e.push(`${id}: ampliação sem autorização verificável'],
  ["C57 passkey: conteúdo assinado", 'if (cd.challenge !== sha256(Buffer.from(corpo, "utf8")).toString("base64url"))', 'if (false)'],
  ["C58 passkey: presença do usuário", 'if ((aut[32] & 0x05) !== 0x05)', 'if (false)'],
  ["C59 escopo em commit próprio", 'if (arqs.includes("registro-agentes/escopo.json") && arqs.some(', 'if (false && arqs.some(', "registro.mjs"],
  ["C60 espelho_hml confere sha256 (entrega 5: do documento D3-CHAVE/1)", 'if (sha256(txt).toString("hex") !== A.documento_sha256)', 'if (false)'],
  ["C61 espelho_hml só d3-chave-1 e canal direto", '} else return `espelho_hml não autoriza ${x.detalhe}`;', '}'],
  ["C62 canal_ramos exclusivo", 'else if (p.startsWith("claude/") && !p.startsWith(`claude/${a.apelido?.toLowerCase()}-`)) E(`${on}: ramo de canal', 'else if (false) E(`${on}: ramo de canal'],
  ["C63 exclusividade entre agentes", 'if (ra === rb && sobrepoe(p, q)) e.push(`exclusividade', 'if (false) e.push(`exclusividade'],
  ["C64 auditor × executor por classe", 'if (!pode.includes(cfg.classe)) E(', 'if (false) E('],
  ["C65 irregular exige tratamento", 'if (!String(x.tratamento || "").trim()) E(', 'if (false) E('],
  ["C66 allowed_signers só commit", 'd.estado === "ativa" && d.finalidade === "commit" &&', 'd.estado === "ativa" &&'],
  ["C67 canal sem chave de commit", 'if (ident && ident.finalidade === "commit") E(', 'if (false) E('],
  ["C68 declarado × observado exige divergência", 'if (difere[k] && !div.has(k)) E(', 'if (false) E('],
  ["C69 divergência encerrada", 'if (!difere[k] && div.has(k)) E(', 'if (false) E('],
  ["C70 HML: cadastro fora do registro", 'if (!r && !(ag.id in ex)) item(', 'if (false) item(', "registro.mjs"],
  ["C71 HML: observação desatualizada", 'item(rot, igual(agora_, guardado) ? "igual" : "divergente"', 'item(rot, "igual"', "registro.mjs"],
  ["C72 M1: fonte obrigatória", 'const faltam = fontesObrigatorias.filter(', 'const faltam = [].filter(', "m1/m1.mjs"],
  ["C73 HML velho", 'else if (velha) item("hml", "indisponivel"', 'else if (false) item("hml", "indisponivel"', "registro.mjs"],
  ["C74 irregularidade só com bloqueio", 'const irregularOk = String(c.irregularidade || "").trim() && a.limites?.bloqueado === true;', 'const irregularOk = String(c.irregularidade || "").trim();'],
  // entrega 5 (P-1 a P-4 do parecer D5 8d95dc0)
  ["C75 P-1 troca de passkey/âncora exige assinatura da passkey anterior", 'if (m) { erros.push(`${rel} difere da raiz de confiança', 'if (false) { erros.push(`${rel} difere da raiz de confiança', "registro.mjs"],
  ["C76 P-1 quem assina a troca é a passkey da raiz (anterior)", 'R.conferirPasskeySync(pkConf, corpoGovernanca(g)', 'R.conferirPasskeySync(parse(vArv), corpoGovernanca(g)', "registro.mjs"],
  ["C77 P-2 espelho_hml só com documento D3-CHAVE/1", 'if (A.tipo === "espelho_hml") return conferirEspelhoD3(A, a, exp, ctx);', 'if (A.tipo === "espelho_hml") return null;'],
  ["C78 P-2 documento assinado pela passkey", 'return m ? `documento D3-CHAVE/1 sem assinatura válida da passkey: ${m}` : null;', 'return null;'],
  ["C79 P-2 núcleo D3-CHAVE/1 fixado por sha256", 'if (!nucleoD3Ok) return "núcleo', 'if (false) return "núcleo'],
  ["C80 P-2 M1 só com a leitura fixada por sha256", 'else if (hmlSha256 && sha256hex(', 'else if (false && sha256hex(', "registro.mjs"],
  ["C81 P-3 data do commit no futuro da rodada", 'if (Date.parse(dataCommit) > Date.parse(agora) + 300e3) erros.push', 'if (false) erros.push', "registro.mjs"],
  ["C82 P-3 limite das datas é o menor entre commit e rodada", 'const tempo = Date.parse(dataCommit) < Date.parse(agora) ? dataCommit : agora;', 'const tempo = dataCommit;', "registro.mjs"],
  ["C83 P-3 leitura do HML datada depois da rodada", 'else if (agora && Date.parse(H.lido_em) > Date.parse(agora) + 300e3) item(', 'else if (false) item(', "registro.mjs"],
  ["C84 P-2 nome da leitura confere com lido_em", 'else if (nomeData && nomeData !== dataLida) item(', 'else if (false) item(', "registro.mjs"],
  ["C85 P-1/S4c a cadeia parte sempre da âncora", '(ancora?.commit || base || null)', '(base || ancora?.commit || null)', "registro.mjs"],
  // evolução de 22/12/2026: bloco operacao (especialidades, horários, disponibilidade, impedimentos, ramos, função) e IAP
  ["C86 O-1 função = papel", 'else if (O.funcao !== f) E(', 'else if (false) E('],
  ["C87 O-2 proposto só com tipos da função", 'if (fora.length && a.situacao === "proposto") E(', 'if (false) E('],
  ["C88 O-2 previstos dentro da função", 'if ((a.ordens.previstos || []).some((t) => !TIPOS_DA_FUNCAO[f].includes(t))) E(', 'if (false) E('],
  ["C89 O-3 especialidade do vocabulário", 'if (!(S.principal in voc)) E(', 'if (false) E('],
  ["C90 O-4 dias 1 a 7 sem repetir", 'if (!Array.isArray(j.dias) || !j.dias.length || j.dias.some((d) => !inteiro(d) || d < 1 || d > 7) || new Set(j.dias).size !== j.dias.length) E(', 'if (false) E('],
  ["C91 O-4 janela que vira a meia-noite", 'fim = ate > de ? ate : ate + 1440', 'fim = ate'],
  ["C92 O-4 exceção fecha o dia", 'if (exc) return { dentro: false', 'if (false) return { dentro: false'],
  ["C93 O-6 impedimento vencido não vale", 'x.desde <= t && (x.ate === null || t < x.ate)', 'x.desde <= t'],
  ["C94 operação restringe o acionamento", 'hml, op ? op.valor : true)', 'hml, true)'],
  ["C95 horário ampliado é ampliação", 'if (novos) add("operacao"', 'if (false) add("operacao"'],
  ["C96 impedimento retirado é ampliação", 'if (!y) add("operacao", `impedimento', 'if (false) add("operacao", `impedimento'],
  ["C97 voltar a disponível é ampliação", 'a.operacao?.disponibilidade?.estado === "disponivel") add("operacao"', 'false) add("operacao"'],
  ["C98 operacao mudada exige evento", 'exige(mudou("operacao") || mudou("natureza"), ["operacao", "formato"], "operacao");', '// mutado'],
  ["C99 tipo novo fora da função", 'if (!(b.ordens?.tipos || []).includes(t) && !TIPOS_DA_FUNCAO[fa].includes(t)) e.push(', 'if (false) e.push('],
  ["C100 O-7 trabalho só do alcance", 'if (!escrita.some(([, q]) => q === p)) E(', 'if (false) E('],
  ["C101 O-7 entrega do D1 ou do próprio agente", 'if (Rm.entrega !== RAMO_ENTREGA_D1 && !doAgente) E(', 'if (false) E('],
  ["C102 O-7 repositório de entrega da classe do papel", 'else if (!(ESCRITA_POR_PAPEL[a.papel] || []).includes(cfg.classe)) E(`ramos.repositorios_entrega', 'else if (false) E(`ramos.repositorios_entrega'],
  ["C103 sistema só do escopo", 'if (a.natureza === "sistema" && !(escopo.sistemas && a.id in escopo.sistemas)) E(', 'if (false) E('],
  ["C104 apelido de sistema não imita D<n>", '!/^D\\d/.test(a.apelido)', 'true'],
  ["C105 max_simultaneas maior é ampliação", '(!inteiro(La.max_simultaneas) || La.max_simultaneas > Lb.max_simultaneas)) add(', 'false) add('],
  ["C106 intervalo_min menor é ampliação", '(!inteiro(La.intervalo_min) || La.intervalo_min < Lb.intervalo_min)) add(', 'false) add('],
  ["C107 limite de simultâneas", '(uso.vivas ?? 0) >= L.max_simultaneas)', 'false)'],
  ["C108 E-6 do D1 na compatibilidade", 'if (ramo !== "entrega/" + cod) motivos_d1.push(', 'if (false) motivos_d1.push('],
  ["C109 separação: o mesmo agente em duas funções", 'if (new Set(ids).size !== ids.length) m.push(', 'if (false) m.push('],
  ["C110 separação: função do papel", 'if (FUNCAO_DO_PAPEL[a.papel] !== f) m.push(', 'if (false) m.push('],
  ["C111 escopo exige operacao", 'if (escopo.exigir_operacao === true) E(', 'if (false) E('],
  ["C112 P-3 nas datas da operação", 'for (const x of a.operacao?.impedimentos || []) if (x?.desde) l.push(x.desde);', '// mutado'],
];
let derrubou = 0;
// controle: a cópia SEM mutação precisa passar; senão, "derrubar" não prova nada
// SO=C30,C33 roda só essas (diagnóstico); a evidência oficial é a rodada completa
const SO = process.env.SO ? process.env.SO.split(",") : null;
const LISTA = SO ? MUT.filter(([n]) => SO.includes(n.split(" ")[0])) : MUT;
for (const [nome, de, para, arquivo = "registro-core.mjs"] of [["C00 controle sem mutação", null, null], ...LISTA]) {
  const orig = fs.readFileSync(path.join(DIR, arquivo), "utf8");
  if (de !== null && !orig.includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "reg-")); fs.cpSync(DIR, path.join(tmp, "registro-agentes"), { recursive: true, filter: (f) => !f.endsWith("ANCORA.json") }); // sem git na cópia: a cadeia da âncora é provada em repositório temporário (E4-06 a E4-08)
  for (const p of ["supabase/pts_hml_janela2_g1eb1t.sql", "custodia/chaves-ordens.json", "custodia/renato-passkey.json", "ponte/v2/chaves/dev1-rotina.json", "ponte/v2/chaves/dev1-claude.json", "custodia/agentes/desenvolvedor-2.json", "custodia/d3-chave/tela/ordens-core.mjs"]) { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.copyFileSync(path.join(RAIZ, p), path.join(tmp, p)); }
  if (de !== null) fs.writeFileSync(path.join(tmp, "registro-agentes", arquivo), orig.replace(de, para));
  const r = spawnSync(process.execPath, ["--test", ...fs.readdirSync(path.join(tmp, "registro-agentes/testes")).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => path.join(tmp, "registro-agentes/testes", f))], { encoding: "utf8" });
  const falhas = (r.stdout.match(/^# fail (\d+)/m) || [])[1];
  if (de === null) { console.log(`${nome}: ${r.status === 0 ? "suíte passa na cópia (ok)" : "FALHA SEM MUTAÇÃO — contraprova inválida"}`); fs.rmSync(tmp, { recursive: true, force: true }); if (r.status !== 0) process.exit(1); continue; }
  const ok = r.status !== 0; if (ok) derrubou++;
  console.log(`${nome}: ${ok ? `derruba a suíte (${falhas} falha(s))` : "NÃO DERRUBA"}`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`contraprova: ${derrubou}/${LISTA.length} mutações derrubam a suíte${SO ? " (parcial)" : ""}`); process.exit(derrubou === LISTA.length ? 0 : 1);
