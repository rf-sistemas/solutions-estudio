#!/bin/bash
# D4 · Demanda nº 20 — mutações: desliga UMA regra de cada vez e confere que os testes pegam. Restaura o arquivo sempre.
# Uso (da raiz do repositório): bash joana-estudio-d4/testes/mutacoes.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"; D=joana-estudio-d4
source $D/testes/base.sh
export D4_PSQL="$PSQL"
BK=$(mktemp -d); vivas=0; mortas=0
restaura() { for f in "$BK"/*; do [ -e "$f" ] && cp "$f" "$D/$(basename "$f" | tr '%' '/')"; done; }
trap 'restaura; parar_pg' EXIT
muta() {  # id arquivo de para testes...
  local id="$1" arq="$2" de="$3" para="$4"; shift 4
  cp "$D/$arq" "$BK/$(echo "$arq" | tr '/' '%')"
  if ! python3 -c 'import sys; p,a,b=sys.argv[1:4]; s=open(p).read(); assert a in s, "trecho ausente"; open(p,"w").write(s.replace(a,b))' "$D/$arq" "$de" "$para" 2>/dev/null; then
    echo "$id NÃO APLICOU (trecho ausente)"; vivas=$((vivas+1)); restaura; return; fi
  if [[ "$arq" == sql/* ]]; then
    $PSQL -q -c "drop database if exists d4" -c "create database d4 template base" >/dev/null 2>&1
    $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f "$D/$arq" >/dev/null 2>&1
  fi
  if node --test --test-concurrency=1 "$@" >/dev/null 2>&1; then echo "$id VIVA ($arq)"; vivas=$((vivas+1)); else echo "$id morta"; mortas=$((mortas+1)); fi
  restaura
  if [[ "$arq" == sql/* ]]; then $PSQL -q -c "drop database if exists d4" -c "create database d4 template base" >/dev/null 2>&1; $PSQL -d d4 -q -f "$D/$arq" >/dev/null 2>&1; fi
}
S=sql/d4_joana_estudio.sql; TB="$D/testes/banco.test.mjs $D/testes/ciclo.test.mjs"; TC=$D/testes/componentes.test.mjs
muta S01 $S "select * into pd from estudio_joana.pedidos where pedido_id = p->>'pedido_id';" "select * into pd from estudio_joana.pedidos where false;" $TB
muta S02 $S "criado_em > now() - interval '10 minutes'" "false" $TB
muta S03 $S "perform pg_advisory_xact_lock(hashtext('estudio_joana.pedido:' || (p->>'pedido_id')));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.dup:' || (p->>'solicitante') || (p->>'projeto') || sha));" "perform 1;" $TB
muta S04 $S "if exists (select 1 from jsonb_object_keys(p) k where k not in" "if false and exists (select 1 from jsonb_object_keys(p) k where k not in" $TB
muta S05 $S "if coalesce(p->>'leitor', '') <> 'joana' and pd.solicitante::text" "if false and pd.solicitante::text" $TB
muta S06 $S "op = 'pedir_correcao' and not exists" "false and not exists" $TB
muta S07 $S "ev.emissor = 'd3-hml' and " "" $TB
muta S08 $S "if coalesce(p->>'humano', '') <> 'renato.couto' then" "if false then" $TB
muta S09 $S "coalesce((p->>'passkey_conferida')::boolean, false) is not true or " "" $TB
muta S10 $S "motor_autorizado boolean not null default false" "motor_autorizado boolean not null default true" $TB
muta S11 $S "begin raise exception 'estudio_joana.eventos é só de inserção'; end" "begin return old; end" $TB
muta S12 $S "if found then return jsonb_build_object('seq', ja.seq, 'novo', false); end if;" "" $TB
muta S13 $S "grant execute on function public.estudio_joana(text, jsonb) to service_role;" "grant execute on function public.estudio_joana(text, jsonb) to authenticated, service_role;" $TB
muta S14 $S "if membro is not true then" "if false then" $TB
muta S15 $S "and em > clock_timestamp() - interval '2 minutes'" "and false" $TB
muta S16 $S "values (pd.demanda, 'joana:estudio', btrim(p->>'texto'))" "values (pd.demanda, 'joana', btrim(p->>'texto'))" $TB
muta S17 $S "if pd.texto_sha256 = sha and pd.projeto" "if pd.projeto" $TB
muta S18 $S "when 'conclusao' then 'entrega' when 'impedimento' then 'impedimento'" "when 'conclusao' then 'andamento' when 'impedimento' then 'andamento'" $TB
muta S19 $S "if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante do pedido escreve nele'); end if;" "" $TB
muta S20 $S "if not pj.ativo then" "if false then" $TB
muta J01 nucleo/cliente-estudio.mjs "guarda.pôr(k, { pedido_id, texto: t, desde: pend?.desde || new Date().toISOString() });   // grava ANTES de enviar" "" $TC
muta J02 nucleo/cliente-estudio.mjs "if (voando.has(chave)) return voando.get(chave);" "" $TC
muta J03 nucleo/cliente-estudio.mjs "      if (r.status >= 400 && r.status < 500) guarda.pôr(k, null);
      return { ok: false, status: r.status, erro: r.j?.erro || \"erro \" + r.status, pendente: r.status === 0 || r.status >= 500 };
    });
  }" "      guarda.pôr(k, null);
      return { ok: false, status: r.status, erro: r.j?.erro || \"erro \" + r.status, pendente: r.status === 0 || r.status >= 500 };
    });
  }" $TC
muta J04 nucleo/cliente-estudio.mjs "motorAutorizado === true" "motorAutorizado" $TC
muta J05 nucleo/cliente-estudio.mjs "const idem = pend && pend.texto === t ? pend.idem :" "const idem =" $TC
muta J06 rota/estudio-joana.ts "Object.keys(c).every((k) => campos.includes(k))" "true" $TC
muta J07 rota/estudio-joana.ts "const eu = { solicitante: usuario.id };" "const eu = { solicitante: corpo?.pedido_id ? usuario.id : usuario.id, leitor: \"joana\" };" $TC
muta J08 motor/guarda-motor.ts "if (r.pode !== true)" "if (r.pode === false)" $TC
muta J09 motor/guarda-motor.ts "try { r = await podeMotor(String(b.protocolo)); } catch { r = null; }" "try { r = await podeMotor(String(b.protocolo)); } catch { r = { pode: true }; }" $TC
muta J10 motor/guarda-motor.ts "if (b.autorizacao_motor !== \"explicita\")" "if (false)" $TC
muta J11 mcp/joana-estudio.ts "texto.trim()" "texto" $TC
muta J12 mcp/joana-estudio.ts "leitor: \"joana\"" "leitor: \"\"" $TC
echo "== mutações: $mortas mortas, $vivas vivas"
