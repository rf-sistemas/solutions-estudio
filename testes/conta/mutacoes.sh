#!/bin/bash
# Contraprova (TSK-20261217-NZ1PNT): cada mutação desliga UMA proteção de conta.js/redefinir.html numa cópia; a suíte tem de cair.
# Uso: SDK_JS=<dist/umd/supabase.js> ./testes/conta/mutacoes.sh   (a partir da raiz do repositório)
set -uo pipefail; : "${SDK_JS:?}"; R=$(pwd); ok=1
mut() {   # $1 nome  $2 arquivo  $3 trecho original  $4 trecho mutado   (SO=MP2 roda só as que começam com MP2)
  [ -n "${SO:-}" ] && [[ "$1" != "$SO"* ]] && return
  local d; d=$(mktemp -d); cp -r "$R/conta.js" "$R/redefinir.html" "$R/index.html" "$R/homologacao.html" "$R/oauth-consent.html" "$R/marca" "$R/ia" "$d/" 2>/dev/null; mkdir -p "$d/testes/conta" "$d/supabase"; cp "$R/testes/conta/conta.test.mjs" "$d/testes/conta/"; cp "$R/supabase/schema.sql" "$d/supabase/"
  python3 - "$d/$2" "$3" "$4" <<'P' || { echo "$1 → trecho não encontrado"; ok=0; return; }
import sys; p, a, b = sys.argv[1:]; t = open(p).read(); assert t.count(a) >= 1; open(p, "w").write(t.replace(a, b))
P
  local caiu; caiu=$(cd "$d" && SDK_JS="$SDK_JS" timeout 500 node --test --test-concurrency=1 testes/conta/conta.test.mjs 2>&1 | grep -E '^not ok' | sed -E 's/^not ok [0-9]+ - (PS-[0-9]+).*/\1/' | tr '\n' ' ')
  if [ -n "$caiu" ]; then echo "$1 → pega por: $caiu"; else echo "$1 → NÃO PEGA"; ok=0; fi; rm -rf "$d"
}
mut "MP1 código fica na barra de endereço"     conta.js 'try { history.replaceState(null, "", loc.pathname); } catch (_) {}' ''
mut "MP2 verificador não apagado ao abrir o link" conta.js '    limparVerificadores();   // uso único' '    // uso único'
mut "MP3 sem PKCE (fluxo implícito)"            conta.js 'flowType: "pkce"' 'flowType: "implicit"'
mut "MP4 encerra outras sessões sempre"          conta.js 'if (encerrarOutras) {' 'if (true) {'
mut "MP5 URL de retorno trocada"                 conta.js 'const REDEFINIR = ORIGEM + "/solutions-estudio/redefinir.html";' 'const REDEFINIR = ORIGEM + "/solutions-estudio/";'
mut "MP6 aceita token na URL (#access_token)"    conta.js 'else if (h.get("access_token")) r.erro = "fluxo_implicito";' ''
mut "MP7 SDK com hash de integridade errado"     conta.js 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV' 'sha384-AAAAr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV'
mut "MP8 resposta não neutra (conta inexistente)" conta.js 'return { ok: true, aviso: "Se o usuário existir' 'if (!email.startsWith("teste")) return { ok: true, aviso: "Usuário não encontrado." }; return { ok: true, aviso: "Se o usuário existir'
mut "MP9 sem reautenticação (troca direta)"      conta.js 'const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } });' 'const re = await chamar("token?grant_type=password", { corpo: { email, password: atual } }); if (re.status !== 200) { re.status = 200; re.j = { access_token: (JSON.parse(sessionStorage.getItem("sol_sessao") || "{}").access_token), user: { email } }; }'
mut "MS1 S-1 sessão curta no localStorage"       conta.js 'if (!ehVerificador(k)) return Object.prototype.hasOwnProperty.call(memoria, k) ? memoria[k] : null;' 'if (!ehVerificador(k)) return localStorage.getItem(k);'
mut "MS1b S-1 sessão curta gravada no localStorage" conta.js 'if (!ehVerificador(k)) { memoria[k] = v; return; }' 'if (!ehVerificador(k)) { localStorage.setItem(k, v); return; }'
mut "MS2 S-1 regra do usuário só depois (queima o link)" conta.js 'const faltas = regras(nova, { usuario: ativo.usuario });' 'const faltas = regras(nova, {});'
mut "MS3 S-2 recuperação sem encerrar as outras"  conta.js 'if (encerrarOutras) { try { const { error } = await c.auth.signOut({ scope: "others" }); outras = !error; } catch (_) { outras = false; } }' ''
mut "MS3b S-2 caixa desmarcada por padrão"         redefinir.html '<input type="checkbox" id="outras" checked>' '<input type="checkbox" id="outras">'
mut "MS4 S-3 sessão anterior fica órfã"             conta.js 'else if (tokenAtual && tokenAtual !== re.j.access_token) {' 'else if (false) {'
mut "MS5 S-4 verificador não vence"                 conta.js 'if ((tem || em) && (!em || agora - em > VALIDADE_VERIFICADOR_MS)) {' 'if (false) {'
mut "MS5b S-4 login não apaga o verificador"         conta.js 'function aoEntrar() { limparRecuperacao(); }' 'function aoEntrar() { }'
mut "MS6 S-5 limite em caracteres"                  conta.js 'if (bytes(s) > 72)' 'if (s.length > 72)'
mut "MU1 mapa usuário→e-mail vazio (volta ao erro da v2)" conta.js 'const USUARIOS = Object.freeze({ "renato.couto": "comercial@rflogistica.com.br" });' 'const USUARIOS = Object.freeze({});'
mut "MU2 C7 transição de volta (2ª tentativa no fabricado)" conta.js 'return chamar("token?grant_type=password", { corpo: { email: emailDo(usuario), password: senha } });' 'const r = await chamar("token?grant_type=password", { corpo: { email: emailDo(usuario), password: senha } }); return r.status === 400 ? chamar("token?grant_type=password", { corpo: { email: String(usuario).trim().toLowerCase() + "@rflogistica.com.br", password: senha } }) : r;'
mut "MU6 C8 semente volta ao e-mail fabricado" supabase/schema.sql "values ('comercial@rflogistica.com.br', 'Renato')" "values ('renato.couto@rflogistica.com.br', 'Renato')"
mut "MU4 usuário deduzido do e-mail (comercial)"           conta.js 'return k || e.split("@")[0]; };' 'return e.split("@")[0]; };'
mut "MU5 oauth-consent com o mapa antigo"                  oauth-consent.html '(USUARIOS[u] || u +' '(u +'
[ $ok = 1 ] && echo "MUTACOES OK (todas pegas)" || { echo "MUTACOES: alguma não foi pega"; exit 1; }
