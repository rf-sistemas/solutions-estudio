# K4K2A3 · F1/F5/F6 + C4 — testes da tela SOL v10 (index.html) em navegador real (Chrome headless), com login simulado e o
# Supabase/funções INTERCEPTADOS (nada sai para a rede). Uso (raiz do repositório, com o index.html servido em 127.0.0.1:8765):
#   python3 -m http.server 8765 --bind 127.0.0.1 &  python3 entregas/k4k2a3-f2/tela_test.py
import os, asyncio, json, sys
from playwright.async_api import async_playwright

PROJETOS = [{"id": "sol", "sigla": "SO", "nome": "Solutions Estúdio", "codigo": "SOL", "versao": 5, "repo": "rf-sistemas/solutions-estudio", "arquivo": "index.html", "ativo": True, "ordem": 0},
            {"id": "mr", "sigla": "MR", "nome": "Sistema MR", "codigo": "CPE", "versao": 473, "repo": "rf-sistemas/contas-por-empresa", "arquivo": "index.html", "ativo": True, "ordem": 1}]
XSS = '<img src=x onerror="window.__xss=1">'
SIT = {"tarefa": "TSK-20261218-7QK2MD", "estado": "atribuida", "executor": "dev1-claude", "revisor": "revisor-auto", "eventos": [{"seq": 1}],
       "evidencias": [{"descricao": XSS, "sha256": XSS, "por": XSS}],
       "entrega": {"ok": False, "erros": [XSS]}, "parecer": None,
       "publicacao": {"pode": True, "bloqueada": False, "faltas": [XSS]}}   # servidor "mentindo": a tela tem de continuar travada
OK = 0; FALHAS = []
def ok(nome, cond, det=""):
    global OK
    if cond: OK += 1; print("ok   ", nome)
    else: FALHAS.append(nome); print("FALHA", nome, det)

async def pagina(b, chamadas, falhar_pedido=0):
    pg = await b.new_page(viewport={"width": 1440, "height": 900})
    estado = {"falhas": falhar_pedido}
    async def rota(route):
        u = route.request.url; m = route.request.method
        if "/rest/v1/projetos" in u: return await route.fulfill(status=200, content_type="application/json", body=json.dumps(PROJETOS))
        if "/rest/v1/" in u: return await route.fulfill(status=200, content_type="application/json", body="[]")
        if "/functions/v1/" in u:
            corpo = route.request.post_data
            chamadas.append({"url": u.split("/functions/v1/")[1], "metodo": m, "corpo": json.loads(corpo) if corpo else None})
            if u.endswith("/pts-hml/pts/v1/painel/pedido-sol"):
                if estado["falhas"] > 0: estado["falhas"] -= 1; return await route.abort()
                return await route.fulfill(status=201, content_type="application/json", body=json.dumps({"tarefa": SIT["tarefa"], "criada": True}))
            if "/pts-hml/pts/v1/painel/sol/" in u: return await route.fulfill(status=200, content_type="application/json", body=json.dumps(SIT))
            if u.endswith("/estudio-motor"): return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "pedido": None, "mensagens": [], "versoes": []}))
            return await route.fulfill(status=200, content_type="application/json", body="{}")
        return await route.abort()
    await pg.route("**/*", lambda r: asyncio.ensure_future(rota(r)) if ("supabase.co" in r.request.url) else asyncio.ensure_future(r.continue_() if "127.0.0.1" in r.request.url else r.abort()))
    await pg.goto("http://127.0.0.1:8765/index.html?token=falso"); await pg.wait_for_timeout(700)
    await pg.evaluate("localStorage.clear()")
    return pg

async def enviar(pg, projeto, texto):
    await pg.evaluate(f"document.querySelector('#listaProj [data-p={projeto}]').click()"); await pg.wait_for_timeout(300)
    await pg.fill("#txt", texto); await pg.evaluate("document.getElementById('btEnv').click()"); await pg.wait_for_timeout(900)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ch = []; pg = await pagina(b, ch)
        await enviar(pg, "sol", "Mostrar o saldo da janela")
        ped = [c for c in ch if c["url"].endswith("painel/pedido-sol")]
        ok("T1 pedido SOL vai à rota F2 do PTS com projeto sol e pedido_id válido", len(ped) == 1 and ped[0]["corpo"]["projeto"] == "sol"
           and set(ped[0]["corpo"]) == {"projeto", "pedido_id", "texto"} and 8 <= len(ped[0]["corpo"]["pedido_id"]) <= 64, ped)
        ok("T2 pedido SOL NÃO chama o Motor pago", not any(c["url"] == "estudio-motor" and (c["corpo"] or {}).get("acao") in ("pedido", "aprovar") for c in ch), ch)
        await pg.wait_for_timeout(600)
        ok("T3 publicar travado na tela mesmo com o servidor dizendo pode=true", await pg.evaluate("document.getElementById('btAp').disabled === true"))
        ok("T4 texto vindo do servidor é escapado (sem execução de HTML)", await pg.evaluate("!window.__xss && !document.querySelector('#devc img[src=x]')"))
        n0 = len(ch); await pg.evaluate("aprovarPedido()"); await pg.wait_for_timeout(300)
        ok("T5 aprovarPedido() no projeto sol não chama nada (aviso)", len(ch) == n0 and await pg.evaluate("document.getElementById('aviso').textContent.includes('bloqueada')"))
        # reenvio depois de falha de rede: o MESMO pedido_id (o servidor devolve a mesma tarefa)
        ch2 = []; pg2 = await pagina(b, ch2, falhar_pedido=1)
        await enviar(pg2, "sol", "Pedido com falha de rede"); await enviar(pg2, "sol", "Pedido com falha de rede")
        ids = [c["corpo"]["pedido_id"] for c in ch2 if c["url"].endswith("painel/pedido-sol")]
        ok("T6 reenvio do mesmo texto após falha usa o MESMO pedido_id", len(ids) == 2 and ids[0] == ids[1], ids)
        await enviar(pg2, "sol", "Outro pedido")
        ids = [c["corpo"]["pedido_id"] for c in ch2 if c["url"].endswith("painel/pedido-sol")]
        ok("T7 pedido novo (outro texto) usa outro pedido_id", len(ids) == 3 and ids[2] != ids[0], ids)
        # outros projetos: sem mudança (MR continua no Motor)
        ch3 = []; pg3 = await pagina(b, ch3)
        await enviar(pg3, "mr", "Ajuste no relatório")
        ok("T8 projeto MR continua indo ao Motor (comportamento de antes) e não toca a rota SOL",
           any(c["url"] == "estudio-motor" and c["corpo"].get("acao") == "pedido" and c["corpo"].get("projeto") == "mr" for c in ch3)
           and not any("pedido-sol" in c["url"] for c in ch3), ch3)
        ok("T9 identificação da versão: SOL v10 (inteira) em meta, constante e selo", await pg.evaluate(
            "document.querySelector('meta[name=rf-versao]').content === '10' && SISTEMA.versao === 10 && document.getElementById('selo').textContent.includes('v10') && SOL_PUBLICACAO_LIGADA === false"))
        ok("T10 (C4) sem parecer do D3: não há botão de aprovar", await pg.evaluate("!document.getElementById('btSolAprovar')"))
        # C4: com entrega conferida + parecer do mesmo commit, o botão aparece; a passkey (simulada) assina e a tela manda o COMMIT ao servidor
        C = "1" * 40
        SIT2 = {**SIT, "entrega": {"ok": True, "ramo": "entrega/ord-20261218-abcd1234", "commit": C, "testes": {"passou": True, "total": 3}, "auditoria_seguranca": False, "sensiveis": [],
                "previa": "https://github.com/rf-sistemas/solutions-estudio/compare/main...entrega/ord-20261218-abcd1234"},
                "parecer": {"resultado": "aprovado", "commit": C}, "aprovacao": None, "publicacao": {"pode": False, "bloqueada": True, "faltas": ["falta aprovação humana do Renato"]}}
        SIT.clear(); SIT.update(SIT2)
        ch4 = []; pg4 = await pagina(b, ch4)
        await pg4.route("**/custodia/renato-passkey.json", lambda r: asyncio.ensure_future(r.fulfill(status=200, content_type="application/json", body='{"credencial":"AAAA"}')))
        await pg4.evaluate("""void (navigator.credentials.get = async (o) => { window.__desafio = new Uint8Array(o.publicKey.challenge).length; const u = (n) => new Uint8Array(n).buffer;
          return { rawId: u(4), response: { authenticatorData: u(37), clientDataJSON: new TextEncoder().encode('{}').buffer, signature: u(70) } }; })""")
        await enviar(pg4, "sol", "Pedido para aprovar"); await pg4.wait_for_timeout(800)
        tem = await pg4.evaluate("!!document.getElementById('btSolAprovar')")
        await pg4.evaluate("document.getElementById('btSolAprovar') && document.getElementById('btSolAprovar').click()"); await pg4.wait_for_timeout(900)
        ap = [c for c in ch4 if c["url"].endswith("/aprovacao")]
        ok("T11 (C4) entrega + parecer do mesmo commit: botão aparece; a passkey assina (desafio de 32 bytes) e a tela envia o COMMIT da entrega",
           tem and len(ap) == 1 and ap[0]["corpo"]["commit"] == C and set(ap[0]["corpo"]) == {"commit", "em", "passkey"} and await pg4.evaluate("window.__desafio === 32"), ap)
        await pg4.evaluate("document.getElementById('btSolAprovar') && (document.getElementById('btSolAprovar').disabled = false)")
        await pg4.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "imagens", "03-sol-v10-aprovar-commit.png"), full_page=False)
        ok("T12 (C4) depois de aprovar, publicar continua travado", await pg4.evaluate("document.getElementById('btAp').disabled === true"))
        await b.close()
    print(f"== tela SOL v10: {OK}/{OK + len(FALHAS)}"); sys.exit(1 if FALHAS else 0)
asyncio.run(main())
