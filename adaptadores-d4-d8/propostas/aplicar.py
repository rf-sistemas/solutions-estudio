#!/usr/bin/env python3
"""D7 · aplica os adaptadores e as barreiras numa CÓPIA do repositório. Uso: python3 aplicar.py <raiz> <peça>...
Peças: edge | ponte | janela | tela | credencial | conector-modulos | conector <index.ts>. Cada troca exige o trecho antigo exatamente uma vez; se o arquivo mudou, para sem gravar nada."""
import json, pathlib, shutil, sys

AQUI = pathlib.Path(__file__).resolve().parent.parent
TRES = '"dev1-claude", "desenvolvedor-2", "desenvolvedor-3"'
OITO = TRES + "".join(f', "desenvolvedor-{n}"' for n in range(4, 9))
F = "supabase/functions/"
M = F + "mcp-estudio-v21/"

def alcance():
    """alcance das rotinas novas: nada foi provado ainda, então nenhum repositório é afirmado (o conector avisa e não bloqueia)"""
    return "".join(f'  "desenvolvedor-{n}": {{ alcanca: [], nao_alcanca: [], evidencia: "rotina nova; prova de alcance pendente" }},\n' for n in range(4, 9))

PECAS = {
  "edge": [(F + "pts-hml/index.ts", [
      # depois da linha da custódia, e não antes: assim a proposta de prontidão do D4 (8c498ab), que troca a linha da central, entra antes ou depois desta
      ('type ChaveFixada } from "./custodia.ts";', 'type ChaveFixada } from "./custodia.ts";\nimport { ROTA as ROTA_EXECUCAO, executarOrdem } from "./execucao-ordens.ts";   // D7: execução única de D4 a D8'),
      ('    if (req.method === "GET" && rota === "/pts/v1/custodia/decisoes") {',
       '    if (req.method === "POST" && (m0 = rota.match(ROTA_EXECUCAO))) {   // D7: receber, sinal, concluir e impedir (pts_d4_acionamento)\n'
       '      const r0 = await exigirSelo(); if (r0) return await fim(r0);\n'
       '      const r = await executarOrdem(sb, emissor!, m0[1], m0[2], corpo); if (r.status >= 400) erro = String(r.corpo.erro ?? "recusado");\n'
       '      return await fim(J(r.corpo, r.status));\n    }\n'
       '    if (req.method === "GET" && rota === "/pts/v1/custodia/decisoes") {')])],
  "ponte": [("ponte/v2/executar.mjs", [
      ('import { notaComSeq, exigirSeq, receberEConferir } from "./nota-core.mjs";', 'import { notaComSeq, exigirSeq, receberEConferir } from "./nota-core.mjs";\nimport { ACOES as EXECUCAO_UNICA, LIBERADAS, ehD4aD8, executarAcao } from "./execucao-core.mjs";   // D7: D4 a D8'),
      ('  try {\n    if (p.acao === "chave_pedido")', '  try {\n    if (ehD4aD8(c.agente) && !LIBERADAS.includes(p.acao)) throw new Error("ação não liberada para D4 a D8");\n    if (p.acao === "chave_pedido")'),
      ('    else if (p.acao === "fase") {', '    else if (EXECUCAO_UNICA.includes(p.acao)) resultado = await executarAcao(api, p, c, await conferidor());   // D7: a mesma conferência de "ordens" e "iniciar"\n'
       '    else if (p.acao === "fase") {')]),
    (".github/workflows/ponte-agentes.yml", [
      ("          PTS_DEV1_HMAC: ${{ secrets.PTS_DEV1_HMAC }}\n", "          PTS_DEV1_HMAC: ${{ secrets.PTS_DEV1_HMAC }}\n"
       + "".join(f"          PTS_DEV{n}_{s}: ${{{{ secrets.PTS_DEV{n}_{s} }}}}\n" for n in range(4, 9) for s in ("TOKEN", "HMAC")))])],
  "janela": [("custodia/ordens-core.mjs", [(f"JANELA_AGENTES = [{TRES}]", f"JANELA_AGENTES = [{OITO}]")])],
  "tela": [("atividade.html", [
      ('<option value="desenvolvedor-3">D3 · desenvolvedor-3</option>', '<option value="desenvolvedor-3">D3 · desenvolvedor-3</option>' + "".join(f'<option value="desenvolvedor-{n}">D{n} · desenvolvedor-{n}</option>' for n in range(4, 9))),
      ('"desenvolvedor-3": "D3" }', '"desenvolvedor-3": "D3"' + "".join(f', "desenvolvedor-{n}": "D{n}"' for n in range(4, 9)) + " }"),
      (f"const ags = [{TRES}].filter", f"const ags = [{OITO}].filter"),
      (f"${{[{TRES}].map(linha)", f"${{[{OITO}].filter((a) => !/-[4-8]$/.test(a) || saldos[a]).map(linha)")])],
  "credencial": [("credencial.html", [
      ('(chave que assina as ordens dela; vale só depois de você autorizar a delegação com a passkey)</label></p>', '(chave que assina as ordens dela; vale só depois de você autorizar a delegação com a passkey)</label></p>\n    <p>'
       + " ".join(f'<label><input type="radio" name="quem" value="d{n}"> <b>Rotina do D{n}</b></label>' for n in range(4, 9)) + "</p>"),
      ('<div class="campo" id="cCif"><label>PONTE_DEV1', '<div class="campo" id="cCif"><label id="lCif">PONTE_DEV1'),
      ('data-c="vCif">Copiar</button></div>\n', 'data-c="vCif">Copiar</button></div>\n    <div id="cServ" style="display:none">\n'
       '      <p><b>No GitHub</b> (Settings → Environments → ponte → Secrets), estes dois. <b>No Supabase</b> (Edge Functions → Secrets), só o segundo, com o nome <b id="lSup"></b>.</p>\n'
       '      <div class="campo"><label id="lTok"></label><input id="vTok" readonly><button class="bt c" data-c="vTok">Copiar</button></div>\n'
       '      <div class="campo"><label id="lHm"></label><input id="vHm" readonly><button class="bt c" data-c="vHm">Copiar</button></div>\n    </div>\n'),
      ('publico = { identidade: "dev1-rotina", agente: "dev1-claude", assinatura_ed25519',
       'const n = /^d[4-8]$/.test(quem) ? quem.slice(1) : null, novo = () => hex(crypto.getRandomValues(new Uint8Array(32)));\n'
       '      if (n) {   // D7: rotina de D4 a D8 — também nascem aqui o token e a chave de selo; ao D1 vai só o resumo do token\n'
       '        $("lAss").textContent = `PONTE_D${n}_ROTINA_ASSINATURA`; $("lCif").textContent = `PONTE_D${n}_ROTINA_CIFRA`; $("lTok").textContent = `PTS_DEV${n}_TOKEN`; $("lHm").textContent = `PTS_DEV${n}_HMAC`; $("lSup").textContent = `PTS_HMAC_DEV${n}`;\n'
       '        $("vTok").value = novo(); $("vHm").value = novo(); $("cServ").style.display = "block"; $("d2").innerHTML = `As duas primeiras são variáveis do ambiente da rotina do <b>D${n}</b>. Não cole em nenhum outro lugar.`;\n      }\n'
       '      publico = { identidade: n ? `d${n}-rotina` : "dev1-rotina", agente: n ? `desenvolvedor-${n}` : "dev1-claude", ...(n ? { token_sha256: hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode($("vTok").value))) } : {}), assinatura_ed25519'),
      ('"Joana" : "rotina do D1"}', '"Joana" : quem === "rotina" ? "rotina do D1" : "rotina do " + quem.toUpperCase()}'),
      ('$("vAss").value = $("vCif").value = ""', '$("vAss").value = $("vCif").value = $("vTok").value = $("vHm").value = ""')])],
  "conector-modulos": [
      (M + "avisos.ts", [(f"const AGENTES = [{TRES}]", f"const AGENTES = [{OITO}]")]),
      (M + "protecao-dados.ts", [(f"= [{TRES}]", f"= [{OITO}]")]),
      (M + "protecao-passo.ts", [(f"export const AGENTES = [{TRES}]", f"export const AGENTES = [{OITO}]")]),
      (M + "roteamento.ts", [('  "desenvolvedor-2": { alcanca: []', alcance() + '  "desenvolvedor-2": { alcanca: []')])],
}
CONECTOR = [
  ("(dev1-claude, desenvolvedor-2, desenvolvedor-3) e o login", "(dev1-claude, desenvolvedor-2 a desenvolvedor-8) e o login"),
  (f"if (!para || ![{TRES}].includes(para)) return nota;", f"if (!para || ![{OITO}].includes(para)) return nota;"),
  ("(dev1-claude, desenvolvedor-2, desenvolvedor-3), dentro da delegação", "(dev1-claude, desenvolvedor-2 a desenvolvedor-8), dentro da delegação"),
  (f'para: z.enum([{TRES}]).describe("Agente destino")', f'para: z.enum([{OITO}]).describe("Agente destino")'),
  (f'agente: z.enum([{TRES}]).optional()', f'agente: z.enum([{OITO}]).optional()'),
]
# só se a linha de saúde do D4 (conector-saude.patch, 8c498ab) já estiver no conector: a Central só considera pronto quem estiver nesta lista
CONECTOR_SAUDE = (f'agentes: [{TRES}], /* D4: a mesma lista', f'agentes: [{OITO}], /* D4: a mesma lista')
NOVOS = {"edge": ("edge/execucao-ordens.ts", F + "pts-hml/execucao-ordens.ts"), "ponte": ("ponte/execucao-core.mjs", "ponte/v2/execucao-core.mjs")}

def trocar(arq, trocas):
    t = arq.read_text(encoding="utf-8")
    for velho, novo in trocas:
        n = t.count(velho)
        if n != 1: sys.exit(f"PARAR: {arq}: esperava 1 ocorrência de {velho[:70]!r}, achei {n}. Nada foi gravado.")
        t = t.replace(velho, novo)
    return t

def main():
    raiz, pedidas, gravar, i = pathlib.Path(sys.argv[1]), sys.argv[2:], {}, 0
    while i < len(pedidas):
        p = pedidas[i]; i += 1
        if p == "conector":
            arq = pathlib.Path(pedidas[i]); i += 1; gravar[arq] = trocar(arq, CONECTOR + ([CONECTOR_SAUDE] if "/* D4: a mesma lista" in arq.read_text(encoding="utf-8") else [])); continue
        for nome, trocas in PECAS[p]:
            gravar[raiz / nome] = trocar(raiz / nome, trocas)
        if p in NOVOS: gravar[raiz / NOVOS[p][1]] = (AQUI / NOVOS[p][0]).read_text(encoding="utf-8")
    for a, t in gravar.items(): a.write_text(t, encoding="utf-8"); print("ok", a)
main()
