#!/bin/bash
# Contraprova (TSK-20261217-NZ1PNT): cada mutação desliga UMA proteção de conta.js/redefinir.html numa cópia; a suíte tem de cair.
# Uso: SDK_JS=<dist/umd/supabase.js> ./testes/conta/mutacoes.sh   (a partir da raiz do repositório)
set -uo pipefail; : "${SDK_JS:?}"; R=$(pwd); ok=1
mut() {   # $1 nome  $2 arquivo  $3 trecho original  $4 trecho mutado
  local d; d=$(mktemp -d); cp -r "$R/conta.js" "$R/redefinir.html" "$R/index.html" "$R/homologacao.html" "$R/marca" "$R/ia" "$d/" 2>/dev/null; mkdir -p "$d/testes/conta"; cp "$R/testes/conta/conta.test.mjs" "$d/testes/conta/"
  python3 - "$d/$2" "$3" "$4" <<'P' || { echo "$1 → trecho não encontrado"; ok=0; return; }
import sys; p, a, b = sys.argv[1:]; t = open(p).read(); assert t.count(a) >= 1; open(p, "w").write(t.replace(a, b))
P
  local caiu; caiu=$(cd "$d" && SDK_JS="$SDK_JS" timeout 500 node --test --test-concurrency=1 testes/conta/conta.test.mjs 2>&1 | grep -E '^not ok' | sed -E 's/^not ok [0-9]+ - (PS-[0-9]+).*/\1/' | tr '\n' ' ')
  if [ -n "$caiu" ]; then echo "$1 → pega por: $caiu"; else echo "$1 → NÃO PEGA"; ok=0; fi; rm -rf "$d"
}
mut "MP1 código fica na barra de endereço"     conta.js 'try { history.replaceState(null, "", loc.pathname); } catch (_) {}' ''
mut "MP2 verificador não apagado quando o link falha" conta.js '} finally { await c.auth.signOut({ scope: "local" }).catch(() => {}); limparRecuperacao(); }' '} finally { }'
mut "MP3 sem PKCE (fluxo implícito)"            conta.js 'flowType: "pkce"' 'flowType: "implicit"'
mut "MP4 encerra outras sessões sempre"          conta.js 'if (encerrarOutras) {' 'if (true) {'
mut "MP5 URL de retorno trocada"                 conta.js 'const REDEFINIR = ORIGEM + "/solutions-estudio/redefinir.html";' 'const REDEFINIR = ORIGEM + "/solutions-estudio/";'
mut "MP6 aceita token na URL (#access_token)"    conta.js 'else if (h.get("access_token")) r.erro = "fluxo_implicito";' ''
mut "MP7 SDK com hash de integridade errado"     conta.js 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV' 'sha384-AAAAr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV'
mut "MP8 resposta não neutra (conta inexistente)" conta.js 'return { ok: true, aviso: "Se o usuário existir' 'if (!email.startsWith("teste")) return { ok: true, aviso: "Usuário não encontrado." }; return { ok: true, aviso: "Se o usuário existir'
mut "MP9 sem reautenticação (troca direta)"      conta.js 'const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } });' 'const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } }); if (re.status !== 200) { re.status = 200; re.j = { access_token: (JSON.parse(sessionStorage.getItem("sol_sessao") || "{}").access_token), user: { email } }; }'
[ $ok = 1 ] && echo "MUTACOES OK (todas pegas)" || { echo "MUTACOES: alguma não foi pega"; exit 1; }
