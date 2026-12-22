#!/bin/bash
# D4 · Demanda nº 20 · 2ª missão (+3ª, v4, v5, v5.1, v5.2, v5.3, v5.4 e v5.5) — mutações: desliga UMA regra de cada vez e confere que os testes pegam.
# A-15: tudo numa CÓPIA temporária da pasta (o original nunca é alterado, nem por um instante) e num Postgres próprio (PORTA 55630):
# outra suíte rodando ao mesmo tempo não carrega SQL mutado. Saída no terminal; em evidencias/ só com D4_EVIDENCIAS=1 (pelo chamador).
# Uso (da raiz do repositório): bash joana-estudio-d4/testes/mutacoes.sh   (D4_MUTA='S10|J25' roda só as escolhidas)
set -uo pipefail
ORIG=$(cd "$(dirname "$0")/../.." && pwd)
COPIA=$(mktemp -d); mkdir -p "$COPIA/r"; cp -r "$ORIG/joana-estudio-d4" "$COPIA/r/"; ln -s "$ORIG/supabase" "$COPIA/r/supabase"
# v4: a guarda e a rota importam ../../custodia/ordens-core.mjs — sem este link, TODA suíte que importa a guarda falhava na importação e
# as mutações "morriam" por isso (defeito do harness até be0b5be, achado na v4). Os CONTROLES abaixo provam que o harness está são.
ln -s "$ORIG/custodia" "$COPIA/r/custodia"
export D4_GIT="$ORIG"   # v5: o teste integrado lê o código do D6/D7/D8 com git show do clone original (a cópia não tem .git)
cd "$COPIA/r"; D=joana-estudio-d4
export PORTA=${PORTA_MUTACOES:-55630}
source $D/testes/base.sh
export D4_PSQL="$PSQL" D4_DB=d4
trap 'parar_pg; rm -rf "$COPIA"' EXIT
vivas=0; mortas=0
controle() {  # mutação NEUTRA (só comentário): tem de ficar VIVA; se "morrer", o harness está quebrado e nada do resto vale
  local id="$1" arq="$2" de="$3" para="$4"; shift 4
  cp "$D/$arq" "$COPIA/guarda"; python3 -c 'import sys; p,a,b=sys.argv[1:4]; s=open(p).read(); assert a in s; open(p,"w").write(s.replace(a,b))' "$D/$arq" "$de" "$para"
  if [[ "$arq" == sql/* ]]; then
    $PSQL -q -c "drop database if exists d4" -c "create database d4 template base" >/dev/null 2>&1
    $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f "$D/$arq" >/dev/null 2>&1; node "$D/testes/apoio/acessos-ficticios.mjs" | $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>&1 || true
  fi
  if node --test --test-concurrency=1 "$@" >/dev/null 2>&1; then echo "$id controle VIVO (harness são)"; else echo "$id controle MORREU: HARNESS QUEBRADO, resultado inválido"; cp "$COPIA/guarda" "$D/$arq"; exit 2; fi
  cp "$COPIA/guarda" "$D/$arq"
}
muta() {  # id arquivo de para testes...
  local id="$1" arq="$2" de="$3" para="$4"; shift 4
  if [[ -n "${D4_MUTA:-}" && ! "$id" =~ ^(${D4_MUTA})$ ]]; then return; fi   # D4_MUTA='S10|S43' roda só essas
  cp "$D/$arq" "$COPIA/guarda"
  if ! python3 -c 'import sys; p,a,b=sys.argv[1:4]; s=open(p).read(); assert a in s, "trecho ausente"; open(p,"w").write(s.replace(a,b))' "$D/$arq" "$de" "$para" 2>/dev/null; then
    echo "$id NÃO APLICOU (trecho ausente)"; vivas=$((vivas+1)); return; fi
  if [[ "$arq" == sql/* ]]; then
    $PSQL -q -c "drop database if exists d4" -c "create database d4 template base" >/dev/null 2>&1
    $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f "$D/$arq" >/dev/null 2>&1 || echo "$id: SQL mutado não carregou"
    node "$D/testes/apoio/acessos-ficticios.mjs" | $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>&1 || true
  fi
  if node --test --test-concurrency=1 "$@" >/dev/null 2>&1; then echo "$id VIVA ($arq)"; vivas=$((vivas+1)); else echo "$id morta"; mortas=$((mortas+1)); fi
  cp "$COPIA/guarda" "$D/$arq"
}
S=sql/d4_joana_estudio.sql; TB="$D/testes/banco.test.mjs $D/testes/novos.test.mjs $D/testes/contraprovas.test.mjs $D/testes/terceira.test.mjs"; TC=$D/testes/componentes.test.mjs; TQ=$D/testes/quarta.test.mjs
controle C00 motor/guarda-motor.ts "// SOL nunca vai ao Motor" "// sol nunca vai ao Motor" $TC $TQ $D/testes/terceira.test.mjs
controle C01 sql/d4_joana_estudio.sql "-- A-16: marcas" "-- a-16: marcas" $TB $TQ
# ---- banco: duplicidade, isolamento, Maestro, cadeia
muta S01 $S "where x0.pedido_id = p->>'pedido_id' or x0.protocolo = (select ap.protocolo from estudio_joana.pedido_apelidos ap where ap.pedido_id = p->>'pedido_id') limit 1;" "where x0.pedido_id = p->>'pedido_id' limit 1;" $TB
muta S02 $S "and criado_em > now() - interval '10 minutes' and not p ? 'demanda_visual'" "and false and not p ? 'demanda_visual'" $TB
muta S03 $S "perform pg_advisory_xact_lock(hashtext('estudio_joana.pedido:' || (p->>'pedido_id')));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.dup:' || (p->>'solicitante') || (p->>'projeto') || sha));" "perform 1;" $TB
muta S04 $S "if exists (select 1 from jsonb_object_keys(p) k where k not in ('pedido_id'" "if false and exists (select 1 from jsonb_object_keys(p) k where k not in ('pedido_id'" $TB
muta S05 $S "if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante lê o próprio pedido'); end if;" "" $TB
muta S06 $S "op = 'pedir_correcao' and not exists" "false and not exists" $TB
muta S07 $S "ev.emissor = 'd3-hml' and " "" $TB
muta S11 $S "begin raise exception 'estudio_joana.eventos é só de inserção'; end" "begin return old; end" $TB
muta S12 $S "if found then return jsonb_build_object('seq', ja, 'novo', false); end if;" "" $TB
muta S13 $S "grant execute on function public.estudio_joana(text, jsonb) to service_role;" "grant execute on function public.estudio_joana(text, jsonb) to authenticated, service_role;" $TB
muta S15 $S "and em > clock_timestamp() - interval '2 minutes'" "and false" $TB
muta S16 $S "values (pd.demanda, 'joana:estudio', btrim(p->>'texto'))" "values (pd.demanda, 'joana', btrim(p->>'texto'))" $TB $D/testes/conferencia-4040970.test.mjs
muta S17 $S "if pd.texto_sha256 = sha and pd.projeto" "if pd.projeto" $TB
muta S18 $S "tipo := case when r.fase = 'conclusao' and ent is not null then 'entrega' when r.fase = 'conclusao' then 'andamento'" "tipo := case when r.fase = 'conclusao' then 'entrega' when false then 'andamento'" $TB
muta S19 $S "if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante do pedido escreve nele'); end if;" "" $TB
muta S20 $S "if not pj.ativo then" "if false then" $TB
muta S40 $S "insert into estudio_joana.pedido_apelidos (pedido_id, protocolo) values (p->>'pedido_id', pd.protocolo) on conflict do nothing;" "" $TB
# ---- A-1 vínculo, A-5/A-6 membros, A-7 hora de origem, A-9 normalização, A-10, A-14, A-16
muta S21 $S "motivo := case when r.projeto is distinct from pd.projeto then" "motivo := case when false then" $TB
muta S22 $S "when position(pd.protocolo in r.txt) = 0 then" "when false then" $TB
muta S23 $S "if pj.projeto is distinct from pd.projeto then return jsonb_build_object('status', 409, 'erro', 'a tarefa é de outro projeto'); end if;" "" $TB
muta S14 $S "m := estudio_joana._membro(pd.projeto, pd.solicitante, 'ver'); if m is not null then return m; end if;   -- A-5" "" $TB
muta S31 $S "if not pap = any(pode) then" "if false then" $TB
muta S32 $S "if n <> 3 then return" "if false then return" $TB
muta S33 $S "'demanda_evento:' || r.id, r.quando);" "'demanda_evento:' || r.id);" $TB $D/testes/conferencia-4040970.test.mjs
muta S41 $S "select regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g')" "select btrim(coalesce(t, ''))" $TB
muta S42 $S "if coalesce(p->>'repetir', '') <> 'true' and exists" "if exists" $TB
muta S34 $S "then (p->>'desde')::bigint else -1 end" "then (p->>'desde')::bigint else 0 end" $TB
muta S37 $S "if p ? 'trabalho' and exists (select 1 from estudio_joana.pedidos where trabalho = p->>'trabalho') then" "if false then" $TB
muta S38 $S "to_char(clock_timestamp(), 'YYYYMMDDHH24MI'));   -- A-16: 1 por minuto" "clock_timestamp()::text);" $TB
muta S39 $S "where d.quando >= desde and d.por = 'joana'" "where d.por = 'joana'" $TB
muta S30 $S "select t in ('vinculo_recusado','motor_recusado','recebimento_confirmado')" "select false" $TB   # v5.5: reapontada (lista ganhou recebimento_confirmado)
# ---- Motor pago (A-2/A-3)
muta S08 $S "if coalesce(p->>'humano', '') <> 'renato.couto' then
      perform" "if false then
      perform" $TB
muta S09 $S " or not estudio_joana._assinatura_ligada(p->'assinatura', tit) then" " then" $TB
muta S10 $S "if coalesce(p->>'corpo', '') <> tit or not" "if not" $TB $TQ
muta S24 $S "and a.projeto = coalesce(p->>'projeto', '') and a.texto_sha256 = sha" "" $TB
muta S25 $S "update estudio_joana.autorizacoes_motor set usos = usos + 1 where id = au.id;" "" $TB
muta S26 $S "a.revogada_em is null and a.expira_em > now() and a.usos < a.usos_max
       and a.projeto" "a.usos < a.usos_max
       and a.projeto" $TB
muta S27 $S "if au.protocolo <> pd.protocolo or au.texto_sha256 <> estudio_joana._sha(estudio_joana._trim(p->>'texto')) then" "if false then" $TB
muta S28 $S "estudio_joana._ts(p->>'em') not between now() - interval '10 minutes' and now() + interval '1 minute'" "false" $TB
muta S29 $S "perform estudio_joana._evento(pd.protocolo, 'motor_uso'," "perform estudio_joana._evento(pd.protocolo, 'andamento'," $TB
muta S35 $S "if jsonb_array_length(a) > 10 then" "if false then" $TB
muta S36 $S "if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'anexo de outro pedido'); end if;" "" $TB
# ---- 3ª missão (parecer D3 0281c11): I-3/M-3, M-1, M-2, M-4, B-1, B-3
muta S43 $S "if pap is null then return jsonb_build_object('status', 403, 'erro', 'sem autorização individual" "if false then return jsonb_build_object('status', 403, 'erro', 'sem autorização individual" $TB
muta S44 $S "tipo := case when par[1] = 'CORRIGIR' then 'correcao_solicitada'" "tipo := case when par[1] = 'CORRIGIR' then 'entrega'" $TB
muta S45 $S "if r.otipo = 'executar' then" "if true then" $TB
muta S46 $S "when e.autor in ('maestro','revisor') then estudio_joana._texto_solicitante(e)" "when false then estudio_joana._texto_solicitante(e)" $TB   # v5.5: reapontada
muta S47 $S "'caminho', pd.projeto || '/' || pd.solicitante || '/' || a.sha256)" "'caminho', pd.projeto || '/' || a.sha256)" $TB
muta S48 $S "elsif not exists (select 1 from estudio_joana.ciencias c" "elsif false and not exists (select 1 from estudio_joana.ciencias c" $TB
muta S49 $S "and (not p ? 'autorizacao' or a.id = (p->>'autorizacao')::bigint)" "" $TB
muta S50 $S "if coalesce(p->>'humano', '') <> 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato autoriza ou revoga acesso'); end if;" "" $TB
muta S51 $S "and cd->>'challenge' = estudio_joana._b64u(sha256(convert_to(corpo, 'UTF8')))" "" $TB
# ---- v4 segurança final (parecer D3 966e5eb: N-1, N-2, V-1, B-1)
muta S52 $S "    raise exception 'autorização do Motor não pode ser alterada depois de gravada (N-2)'; end if;" "    null; end if;" $TQ
muta S53 $S "  if new.usos <> old.usos and new.usos <> old.usos + 1 then raise exception 'usos só aumentam de 1 em 1'; end if;" "" $TQ
muta S54 $S "or m[5]::int not between 1 and 24 or new.usos <> 0" "or new.usos <> 0" $TQ
muta S55 $S "or new.expira_em > estudio_joana._ts(m[6]) + make_interval(hours => m[5]::int) + interval '11 minutes' then" "then" $TQ
muta S56 $S "create trigger usos_motor_imutaveis before update or delete" "create trigger usos_motor_imutaveis before update" $TQ
muta S57 $S "if n >= 12 then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'limite de 12" "if n >= 99 then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'limite de 12" $TQ
muta S58 $S "if r.uso is null then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false" "if false then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false" $TQ
muta S59 $S "jsonb_build_object('status', case when x->>0 = p->>'pedido_motor' then 200 else 409 end, 'ok', x->>0 = p->>'pedido_motor'," "jsonb_build_object('status', 200, 'ok', true," $TQ
muta S60 $S "when r.para = r.executor then 'a ordem é do próprio executor da tarefa'" "when false then ''" $TQ
muta S61 $S "vin := case when r.para is distinct from 'desenvolvedor-3' and r.para is distinct from r.revisor then" "vin := case when false then" $TQ
muta S62 $S "when ult is null then 'parecer antes de qualquer entrega registrada'" "when false then ''" $TQ
muta S63 $S "when par[3] is distinct from ult->>'commit' then" "when false then" $TQ
muta S64 $S "when par[2] is distinct from coalesce(r.ordem_id, r.codigo) and par[2] is distinct from r.codigo then" "when false then" $TQ
muta S65 $S "'vinculo_recusado', case when integral then e.dados->>'vinculo_recusado' end," "'vinculo_recusado', e.dados->>'vinculo_recusado'," $TQ
muta S66 $S "  if p->>'corpo' is null or p->'assinatura' is null then
    return jsonb_build_object('status', 403, 'erro', 'cadastro e ciência só com a passkey do Renato (o texto \"renato.couto\" não basta)'); end if;" "" $TQ
muta S67 $S "  if not found then return jsonb_build_object('status', 409, 'erro', 'esta assinatura de cadastro já foi usada'); end if;" "" $TQ
muta S68 $S "     and estudio_joana._assinatura_ligada(a.assinatura, a.corpo);" ";" $TQ
muta S69 $S "                  (select count(*) from estudio_joana.eventos e where e.tipo = 'motor_uso' and e.dados->>'autorizacao' = p_aut::text))::int" "                  0)::int" $TQ
# ---- componentes (cliente, rota, MCP, guarda, adaptador)
muta J01 nucleo/cliente-estudio.mjs "L.push(item); gravarFila(projeto, L);" "L.push(item);" $TC
muta J02 nucleo/cliente-estudio.mjs "if (voando.has(chave)) return voando.get(chave);" "" $TC
muta J03 nucleo/cliente-estudio.mjs "if (r.status >= 400 && r.status < 500) tirar(projeto, item.pedido_id);" "tirar(projeto, item.pedido_id);" $TC
muta J04 nucleo/cliente-estudio.mjs "return RE_PROTOCOLO.test(String(protocolo || \"\"))" "return true" $TC
muta J05 nucleo/cliente-estudio.mjs "pend && norm(pend.texto) === norm(t) && !repetir ? pend.idem :" "" $TC
muta J24 nucleo/cliente-estudio.mjs "for (const item of L) resultados.push(await enviarItem(projeto, item));" "resultados.push(await enviarItem(projeto, L.at(-1)));" $TC
muta J06 rota/estudio-joana.ts "Object.keys(c).every((k) => campos.includes(k))" "true" $TC
muta J07 rota/estudio-joana.ts "const eu = { solicitante: usuario.id };" "const eu = { solicitante: usuario.id, leitor: \"joana\" };" $TC
muta J14 rota/estudio-joana.ts "if (!confereTipo(b, String(corpo.tipo)))" "if (false)" $TC
muta J15 rota/estudio-joana.ts "if (!pode || pode.status !== 200) return daBanco(pode);" "" $TC
muta J16 rota/estudio-joana.ts "if (!i || i.tamanho !== Number(a.tamanho))" "if (false)" $TC
muta J17 rota/estudio-joana.ts "!/^[0-9]{1,15}\$/.test(d)" "false" $TC
muta J08 motor/guarda-motor.ts "if (r.pode !== true)" "if (r.pode === false)" $TC $TQ
muta J09 motor/guarda-motor.ts "if (!r || typeof r !== \"object\") return { ok: false, status: 503, erro: \"não foi possível registrar" "if (false) return { ok: false, status: 503, erro: \"não foi possível registrar" $TC
muta J25 motor/guarda-motor.ts "if (m === null) return" "if (true) return" $TC
muta J26 motor/guarda-motor.ts "r.contrato !== CONTRATO || " "" $TC
muta J27 motor/guarda-motor.ts " || !a.corpo.startsWith(prefixo)" "" $TC
muta J28 rota/estudio-joana.ts "const caminho = \`\${corpo.projeto}/\${usuario.id}/\${sha}\`;" "const caminho = \`\${corpo.projeto}/\${sha}\`;" $TC
muta J29 motor/guarda-motor.ts "if (agora >= l.vence) return" "if (false) return" $TQ
muta J30 motor/guarda-motor.ts "if ((usados as number) >= l.usos) return" "if (false) return" $TQ
muta J31 motor/guarda-motor.ts "  if (r.repetido === true) return" "  if (false) return" $TQ
muta J32 motor/guarda-motor.ts "|| (r.usados as number) > c.limites.usos)" ")" $TQ
muta J33 motor/guarda-motor.ts "  if (!tem) return" "  if (false) return" $TQ
muta J34 motor/guarda-motor.ts "  if (m !== null) return { ok: false, status: 403, erro: \"continuação do Motor recusada: passkey" "  if (false) return { ok: false, status: 403, erro: \"continuação do Motor recusada: passkey" $TQ
muta J35 motor/guarda-motor.ts "(r.continuacao as number) > MAX_CONTINUACOES)" "false)" $TQ
muta J36 motor/guarda-motor.ts "  if (l.em > agora + 5 * 60e3) return" "  if (false) return" $TQ
muta J37 rota/estudio-joana.ts "  if (!cadastro) return resp(503" "  if (false) return resp(503" $TQ
muta J38 rota/conferir-cadastro.ts "      if (motivo !== null) return" "      if (false) return" $TQ
muta J39 rota/conferir-cadastro.ts "if (!m || m[1] !== a.projeto || m[2] !== pessoa || m[3] !== a.papel)" "if (!m)" $TQ
muta J40 adaptador/canal-joana-d4.mjs "  if (typeof msg.audio === \"string\") {" "  if (false) {" $TQ
muta J41 adaptador/canal-joana-d4.mjs "    if (local && r.anexo.sha256 !== local) throw" "    if (false) throw" $TQ
muta J42 adaptador/canal-joana-d4.mjs "    if (_hash_d6 && _hash_d6 !== local) throw" "    if (false) throw" $TQ
muta J43 implantacao/estudio-motor/index.ts "if (!c.ok) return J({ erro: c.erro }, c.status); }" "}" $TC
muta J44 implantacao/estudio-motor/index.ts "      const vin = await vincularMotor(uso, id, banco); if (!vin.ok) return J({ erro: vin.erro }, vin.status);" "" $TC
muta J10 motor/guarda-motor.ts "if (b.protocolo === undefined || b.protocolo === null || b.protocolo === \"\")" "if (false)" $TC
muta J13 motor/guarda-motor.ts "if (projeto === \"sol\")" "if (false)" $TC
muta J11 mcp/joana-estudio.ts "texto.trim()" "texto" $TC
muta J12 mcp/joana-estudio.ts "leitor: \"joana\"" "leitor: \"\"" $TC
muta J18 mcp/joana-estudio.ts "&& a.nova !== true) return { ja_encaminhado" "&& false) return { ja_encaminhado" $TC
muta J19 mcp/joana-estudio.ts "if (await sha256(b) !== m.sha256)" "if (false)" $TC
muta J20 adaptador/canal-joana-d4.mjs "pedido_id: \"ped-\" + sem.slice(0, 24)" "pedido_id: \"ped-\" + [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, \"0\")).join(\"\")" $TC
muta J21 adaptador/canal-joana-d4.mjs "if (feito && feito.protocolo) return feito;" "" $TC
muta J22 adaptador/canal-joana-d4.mjs "if (a.sha256 && r.anexo.sha256 !== a.sha256)" "if (false)" $TC
muta J23 adaptador/canal-joana-d4.mjs "if (e.autor === \"solicitante\" || e.autor === \"sistema\" || e.autor === \"renato\") continue;" "" $TC
# ---- v5 (etapa 8): C-2, guarda do Maestro, uma conversa por demanda, INT-1
E8=$D/testes/etapa8.test.mjs; IN=$D/testes/integrado-d6-d7.test.mjs
controle C02 sql/d4_joana_estudio.sql "-- v5 · C-2: o histórico de aprovações é só de inserção" "-- v5 · c-2: o histórico de aprovações é só de inserção" $E8
muta S70 $S "if u.seq is null then return jsonb_build_object('ok', false, 'status', 428" "if false then return jsonb_build_object('ok', false, 'status', 428" $E8
muta S71 $S "if u.tipo = 'revogacao' then return" "if false then return" $E8
muta S72 $S "if u.hash_conteudo is distinct from p_hash then" "if false then" $E8
muta S74 $S "a.projeto = p_projeto and a.revisao = p_revisao and a.demanda = p_demanda" "a.projeto = p_projeto and a.demanda = p_demanda" $E8
muta S75 $S "if pd.demanda_visual is not null and prot is null then" "if false then" $E8
muta S76 $S "when pd.demanda_visual is not null then 'o pedido é da demanda visual '" "when false then 'o pedido é da demanda visual '" $E8
muta S77 $S "if pd.solicitante <> (p->>'solicitante')::uuid then
          return jsonb_build_object('status', 409, 'erro', 'a demanda '" "if false then
          return jsonb_build_object('status', 409, 'erro', 'a demanda '" $E8
muta S78 $S "if av.por = (p->>'pessoa')::uuid and av.tipo = p->>'tipo'" "if true or av.por = (p->>'pessoa')::uuid and av.tipo = p->>'tipo'" $E8
muta S79 $S "if ev->>'seq' is distinct from (s + 1)::text or ev->>'anterior' is distinct from ult then" "if false then" $E8
muta S80 $S "or ev->>'por' <> p->>'pessoa' " "" $E8
muta S81 $S "
         or (p->>'canonico')::jsonb <> ev - 'hash' then" " then" $E8
muta S82 $S "or ev->'publicacao_autorizada' <> 'false'::jsonb then" "then" $E8
muta S83 $S "if not estudio_joana._revisor_valido(p->>'projeto', (p->>'pessoa')::uuid) then" "if false then" $E8
muta S84 $S "when 'decidir' then array['dono','coordenacao']" "when 'decidir' then array['dono','coordenacao','desenvolvimento']" $E8
muta S85 $S "create trigger aprovacoes_visuais_imutaveis before update or delete on estudio_joana.aprovacoes_visuais for each row execute function estudio_joana._so_insercao();" "" $E8
muta S92 $S "create trigger aprovacoes_visuais_sem_truncate before truncate" "create trigger aprovacoes_visuais_sem_truncate after insert" $E8
muta S86 $S "if p->>'tipo' = 'pedido_correcao' and nt is null then" "if false then" $E8
muta S87 $S "not between now() - interval '2 minutes' and now() + interval '1 minute' then
      return jsonb_build_object('status', 422, 'erro', 'hora do evento" "is null then
      return jsonb_build_object('status', 422, 'erro', 'hora do evento" $E8
muta S88 $S "'correcao_solicitada' else 'aprovacao_visual' end, 'servidor'" "'aprovacao_visual' else 'aprovacao_visual' end, 'servidor'" $E8
muta S89 $S "and estudio_joana._assinatura_ligada(r.assinatura, r.corpo)) \$\$;" "and true) \$\$;" $E8
muta S90 $S "or ev->'versao' <> jsonb_build_object('marcada', vm, 'entregue', ve)" "" $E8
muta S91 $S "and r.corpo ~ ('^ESTUDIO-CADASTRO/1 revisor '" "and true or r.corpo ~ ('^ESTUDIO-CADASTRO/1 revisor '" $E8
muta J45 rota/aprovacoes.ts "  if (fora.length) return resp(422" "  if (false) return resp(422" $E8
muta J46 rota/aprovacoes.ts "assinar(new TextEncoder().encode(ev.hash as string))" "assinar(new TextEncoder().encode(can))" $E8
muta J47 rota/aprovacoes.ts "    if (g && g.status === 409 && g.repetir === true) continue;" "" $E8
muta J48 rota/aprovacoes.ts "  if (tipo === \"pedido_correcao\" && !nota) return resp(422" "  if (false) return resp(422" $E8
muta J49 adaptador/canal-joana-d4.mjs "(demanda ? \":\" + revisao + \":\" + demanda : \"\")" "\"\"" $E8
muta J50 rota/conferir-cadastro.ts "      if (motivo !== null) return { status: 403, erro: \"revisor visual" "      if (false) return { status: 403, erro: \"revisor visual" $E8
muta J51 mcp/joana-estudio.ts "        if (g.ok !== true) throw" "        if (false) throw" $E8
muta J52 nucleo/cliente-estudio.mjs "      ...(item.demanda_visual ? { demanda_visual: item.demanda_visual, revisao_visual: item.revisao_visual } : {}) };" " };" $E8
muta J53 rota/estudio-joana.ts "  if (c2) { try { return await rotaAprovacoes(" "  if (false) { try { return await rotaAprovacoes(" $E8
muta J54 adaptador/canal-joana-d4.mjs "      if (q.demanda && (p.demanda_visual !== q.demanda || (q.revisao && p.revisao_visual !== q.revisao))) continue;" "" $E8
muta J55 adaptador/canal-joana-d4.mjs "    if (_hash_d6 && _hash_d6 !== local) throw" "    if (_hash_d6 && _hash_d6 === local) throw" $IN
# ---- v5.1: conferência do 4040970 (CV-2, I-1, I-2) — as sondas rodam em bancos novos feitos do SQL (mutado) desta cópia
CF=$D/testes/conferencia-4040970.test.mjs
controle C03 sql/d4_joana_estudio.sql "-- v5.1 · I-1 (D5): permissões." "-- v5.1 · i-1 (D5): permissões." $CF
muta S93 $S "if not estudio_joana._login_joana(p->>'login_mcp') then
      s := estudio_joana._joana_integral_atende" "if false then
      s := estudio_joana._joana_integral_atende" $CF   # v5.5: reapontada (CV-2 agora com a via da Joana integral)
muta S94 $S "-- v5.1 · CV-2: o encaminhamento aparece ao solicitante como da Joana; só o login próprio dela
    if not estudio_joana._login_joana(p->>'login_mcp') then" "-- v5.1 · CV-2: o encaminhamento aparece ao solicitante como da Joana; só o login próprio dela
    if false then" $CF
muta S95 $S "-- v5.1 · CV-2: só o login próprio da Joana encaminha (recusado aqui, nenhuma tarefa chega a ser criada)
    if not estudio_joana._login_joana(p->>'login_mcp') then" "-- v5.1 · CV-2: só o login próprio da Joana encaminha (recusado aqui, nenhuma tarefa chega a ser criada)
    if false then" $CF
muta S96 $S "where user_id = \$1 and papel = ''joana'' and ativo)' into ok" "where user_id = \$1 and ativo)' into ok" $CF
muta S97 $S "where user_id = \$1 and papel = ''joana'' and ativo)' into ok" "where user_id = \$1 and papel = ''joana'')' into ok" $CF
muta S98 $S "and por = 'joana'
             and estudio_joana._comentario_da_joana(pd.demanda, texto, quando) order by id loop" "and por = 'joana'
             order by id loop" $CF
muta S99 $S "join public.mcp_acessos a on a.user_id = l.user_id and a.papel = ''joana''
             where l.ferramenta" "join public.mcp_acessos a on a.user_id = l.user_id
             where l.ferramenta" $CF
muta S100 $S "and l.args->>''texto'' = \$2" "and \$2 is not null" $CF
muta S101 $S "if falhas <> '' then raise exception" "if false then raise exception" $CF
muta S102 $S "revoke all on all sequences in schema estudio_joana from public, anon, authenticated, service_role;" "" $CF
muta S103 $S "revoke all on all functions in schema estudio_joana from public, anon, authenticated, service_role;" "revoke all on all functions in schema estudio_joana from public, anon, authenticated;" $CF
muta S104 $S "where projeto = p->>'projeto' and revisao = p->>'revisao' and demanda = p->>'demanda' and idem = p->>'idem';" "where idem = p->>'idem';" $CF
muta S105 $S "where projeto = p->>'projeto' and revisao = p->>'revisao' and demanda = p->>'demanda' order by seq desc limit 1;" "where true order by seq desc limit 1;" $CF
muta S106 $S "where p_projeto is null or projeto = p_projeto order by projeto, revisao, demanda, seq loop" "order by projeto, revisao, demanda, seq loop" $CF
muta S107 $S "and (p->>'demanda' is null or a.demanda = p->>'demanda')" "" $CF
muta J56 rota/aprovacoes.ts "if (e.projeto !== projeto || (revisao && e.revisao !== revisao) || (demanda && e.demanda !== demanda)) return resp(502" "if (false) return resp(502" $CF
muta J57 mcp/joana-estudio.ts "  const login = op.loginMcp ? { login_mcp: op.loginMcp } : {};" "  const login = {};" $CF
muta J58 rota/aprovacoes.ts "...(revisao ? { revisao } : {}), ...(demanda ? { demanda } : {}) });" "...(revisao ? { revisao } : {}) });" $CF
# ---- v5.2: recebimento automático (recebimento/1) — reentrega, caixa, reserva do encaminhamento, recebedor
TR=$D/testes/recebimento.test.mjs
controle C04 sql/d4_joana_estudio.sql "-- v5.2 · recebimento/1: o que entra" "-- v5.2 · Recebimento/1: o que entra" $TR
muta S108 $S "if rc.situacao = 'respondida' then
        return jsonb_build_object('status', 200, 'ja_existia', true, 'ja_respondida'" "if false then
        return jsonb_build_object('status', 200, 'ja_existia', true, 'ja_respondida'" $TR
muta S109 $S "where protocolo = new.protocolo and exige_resposta and situacao = 'pendente' and evento < new.seq
       and case" "where false
       and case" $TR   # v5.5: reapontada
muta S110 $S " and (r0.reservado_ate is null or r0.reservado_ate < clock_timestamp() or r0.reservado_por = p->>'consumidor')" "" $TR
# S111 (tirar "for update skip locked" de recebimento_proximos) é EQUIVALENTE hoje: _sincronizar_novidades, chamada antes, já pega a
# trava "estudio_joana.marca" e serializa os recebedores; o skip locked fica como 2ª camada. R10 prova o comportamento (B não pega o item de A).
muta S112 $S "if tit is not null and tit <> p->>'chave' and exp >" "if false and tit <> p->>'chave' and exp >" $TR
muta S113 $S "if not estudio_joana._login_joana(p->>'login_mcp') then
      return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana usa a caixa" "if false then
      return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana usa a caixa" $TR
muta S114 $S "if tg_op = 'DELETE' then raise exception 'recebimento: não se apaga" "if false then raise exception 'recebimento: não se apaga" $TR
muta S115 $S "if old.situacao <> 'pendente' and (new.situacao" "if false and (new.situacao" $TR
muta S116 $S "or new.entregas < old.entregas then" "or false then" $TR
muta S117 $S "if rc.situacao = 'tratada' then return jsonb_build_object('status', 409" "if false then return jsonb_build_object('status', 409" $TR
muta S118 $S "and protocolo = pd.protocolo for update;" "and protocolo = pd.protocolo;" $TR
muta S121 $S "if rc.situacao = 'tratada' then return jsonb_build_object('status', 200, 'ja_tratada'" "if false then return jsonb_build_object('status', 200, 'ja_tratada'" $TR
muta S122 $S "if rc.situacao = 'respondida' then return jsonb_build_object('status', 409, 'erro', 'mensagem já respondida')" "if false then return jsonb_build_object('status', 409, 'erro', 'mensagem já respondida')" $TR
muta S119 $S "if exists (select 1 from estudio_joana.encaminhamentos where protocolo = pd.protocolo) and coalesce(p->>'nova', '') <> 'true' then" "if false then" $TR
muta S120 $S "delete from estudio_joana.reservas_encaminhamento where protocolo = pd.protocolo and chave = p->>'chave';" "delete from estudio_joana.reservas_encaminhamento where protocolo = pd.protocolo;" $TR
muta J59 mcp/joana-estudio.ts "const rs = confere(await rpc(\"reservar_encaminhamento\", { ...login, protocolo: a.protocolo, chave, ...(a.nova === true ? { nova: true } : {}) }));" "const rs: any = {};" $TR $D/testes/etapa8.test.mjs
muta J60 mcp/joana-estudio.ts "await rpc(\"reservar_encaminhamento\", { ...login, protocolo: a.protocolo, chave, liberar: true }).catch(() => null); throw e;" "throw e;" $TR $D/testes/etapa8.test.mjs
muta J61 mcp/joana-estudio.ts "(a.responde_a ? await idemDaMensagem(a.responde_a) : await idemPadrao(a.protocolo, a.texto))" "await idemPadrao(a.protocolo, a.texto)" $TR
muta J62 mcp/joana-estudio.ts "...(a.responde_a ? { responde_a: a.responde_a } : {})," "" $TR
muta J63 recebimento/recebedor-joana.mjs "responde_a: item.evento, idem: item.idem_resposta" "idem: item.idem_resposta" $TR
muta J64 recebimento/recebedor-joana.mjs "try { return await rpc(op, p); } catch (e) { erro = e; if (i < tentativas - 1) await espera(base_ms * 2 ** i); }" "return await rpc(op, p);" $TR
# ---- v5.3: integração ao recebimento automático v0.2 ORIGINAL do D1 (f3e6a01), confirmação técnica, monitor do D5 e leitor M-1 × trava do D1 (63a50e3)
TV=$D/testes/integracao-eventos-v02.test.mjs; TT=$D/testes/trava-entrega.test.mjs
controle C05 sql/d4_joana_estudio.sql "-- v5.3 · confirmação TÉCNICA de uma mensagem" "-- v5.3 · Confirmação TÉCNICA de uma mensagem" $TV $TR $TT
muta S123 $S "if old.confirmado_em is not null and (new.confirmado_em" "if false and (new.confirmado_em" $TR
muta S124 $S "if rc.confirmado_em is not null then
    return jsonb_build_object('status', 200, 'ja_confirmado'" "if false then
    return jsonb_build_object('status', 200, 'ja_confirmado'" $TR $TV
muta S125 $S "if rc.situacao <> 'pendente' then return jsonb_build_object('status', 200, 'dispensada'" "if false then return jsonb_build_object('status', 200, 'dispensada'" $TR $TV
muta S126 $S "if not rc.exige_resposta then return jsonb_build_object('status', 422" "if false then return jsonb_build_object('status', 422" $TR
muta S127 $S "v.event_id like 'evt_est_%' and v.entregue_em is not null" "v.event_id like 'evt_est_%'" $TV
muta S128 $S "join prova_eventos.assinaturas s on s.id = v.assinatura and s.nome = 'solutions.estudio.mensagem'" "join prova_eventos.assinaturas s on s.id = v.assinatura" $TV
muta S129 $S " and (v.corpo::jsonb #>> '{data,seq}') = rc0.evento::text" "" $TV
muta S130 $S "select rc0.evento, min(v.entregue_em) quando" "select rc0.evento, max(v.entregue_em) quando" $TV
muta S131 $S "  n := n + estudio_joana._confirmar_pelos_eventos(pd.protocolo);" "" $TV
muta S132 $S "  perform estudio_joana._confirmar_pelos_eventos(null);" "" $TV
muta S133 $S "if coalesce((env->>'esgotados_sem_resposta')::int, 0) > 0 then" "if false then" $TV
muta S134 $S "or (ver is not null and (ver->>'em')::timestamptz < clock_timestamp() - make_interval(mins => tol)) then 'parado'" "then 'parado'" $TV
muta S135 $S "< clock_timestamp() + interval '2 hours' then" "< clock_timestamp() then" $TV
muta S136 $S "or (agenda->>'ativa') is distinct from 'true'" "or false" $TV
muta S137 $S "elsif ver->>'resultado' is distinct from 'succeeded' and" "elsif false and" $TV
muta S138 $S "grant execute on function public.estudio_joana_monitor(int) to estudio_monitor_leitura;" "" $TV
muta S139 $S "revoke all on function public.estudio_joana_monitor(int) from public, anon, authenticated;" "" $TV $D/testes/banco.test.mjs
muta S140 $S "commit=([0-9a-f]{40})[ \t\r]*\$', 'g')" "commit=([0-9a-f]{40})[ \t]*\$', 'g')" $TT
muta S141 $S "order by t.i desc limit 1); end if;" "order by t.i limit 1); end if;" $TT
muta S142 $S "'(?n)^[ \t]*ENTREGA:[ \t]*repo=" "'(?n)^ENTREGA: repo=" $TT
muta S143 $S "'recebimento_confirmar', 'recebimento_recuperar') then" "'recebimento_confirmar_x', 'recebimento_recuperar') then" $TR $TV
# S144 (fonte do evento de confirmação não única) é EQUIVALENTE hoje: os dois caminhos travam a linha (for update / skip locked) e conferem
# confirmado_em antes de gravar, e o gatilho recebimento_protegido recusa mudar a confirmação; a fonte única fica como 2ª camada (V04, V05, R11).
muta J65 recebimento/recebedor-joana.mjs "if (confirmar && item.exige === \"resposta\" && !item.confirmado_em) {" "if (false) {" $TR
muta J66 recebimento/recebedor-joana.mjs "if (c.status === 201) resumo.confirmadas++;" "if (c.status === 201) resumo.confirmadas += 0;" $TR
# ---- v5.4: sessões manuais (SESSAO-MANUAL/1 do D6 6dff85a → D1), tela técnico × definitiva, recuperação; trava revalidada no D1 040253f (S140–S142 acima)
T54=$D/testes/v54.test.mjs
controle C06 sql/d4_joana_estudio.sql "-- v5.4 · SESSÕES MANUAIS (contrato" "-- v5.4 · Sessões MANUAIS (contrato" $T54
muta S145 $S "and greatest(x.ultima_entrega, x.confirmado_em) < clock_timestamp() - make_interval(mins => lim)" "and true" $T54
muta S146 $S "and (x.recuperado_em is null or x.recuperado_em < clock_timestamp() - make_interval(mins => lim))" "" $T54
muta S147 $S "and (x.reservado_ate is null or x.reservado_ate < clock_timestamp())
                   order by x.evento" "order by x.evento" $T54
# S148 (tirar "entregue" da recuperação) é EQUIVALENTE: sem entrega nem confirmação, greatest(ultima_entrega, confirmado_em) é nulo e a
# janela já exclui; a condição fica explícita só por clareza. J79 (tirar ehLinhaDeSessao em registrarLinha) também: o leitor do D6 recusa a
# mesma linha com a mesma regex (422 nos dois casos); fica como defesa em profundidade.
muta S149 $S "'escalar', rc.recuperacoes > mx," "'escalar', false," $T54
muta S150 $S "where x.situacao = 'pendente' and (x.primeira_entrega" "where (x.primeira_entrega" $T54
muta S151 $S "if new.recuperacoes < old.recuperacoes then raise" "if false then raise" $T54
muta S152 $S "'recebimento_confirmar', 'recebimento_recuperar') then" "'recebimento_confirmar') then" $T54
muta S153 $S "ch := (ev->>'sessao_id') || '|' || (ev->>'tipo') || '|' || (ev->>'em') || '|' || (ev->>'dev');" "ch := (ev->>'sessao_id') || '|' || (ev->>'tipo') || '|' || clock_timestamp()::text || '|' || (ev->>'dev');" $T54
muta S154 $S "'status', case when novo is not null then 201 else 200 end" "'status', 201" $T54
muta S155 $S "elsif (st between 200 and 299) or st in (400, 409, 422) then" "elsif (st between 200 and 299) then" $T54
muta S156 $S "coalesce(p->'resposta'->>'ok', 'true') = 'true'" "true" $T54
muta S157 $S "proxima_em = clock_timestamp() + make_interval(mins => least(60, (2 ^ least(x.tentativas, 6))::int))" "proxima_em = clock_timestamp()" $T54
muta S158 $S "if (old.enviado_em is not null or old.recusado_em is not null) and" "if false and" $T54
muta S159 $S "if tg_op = 'DELETE' then raise exception 'sessoes_saida: não se apaga" "if false then raise exception 'sessoes_saida: não se apaga" $T54
muta S160 $S "if new.chave <> old.chave or new.evento <> old.evento or" "if new.chave <> old.chave or" $T54
muta S161 $S "if x.enviado_em is not null or x.recusado_em is not null then return jsonb_build_object('status', 200, 'ja_final'" "if false then return jsonb_build_object('status', 200, 'ja_final'" $T54
muta S162 $S "set proxima_em = clock_timestamp() + interval '2 minutes'" "set proxima_em = s.proxima_em" $T54
muta S163 $S "or coalesce(ev->>'dev', '') !~ '^D[1-8]\$'" "" $T54
muta S164 $S "'natureza', case e.tipo when 'resposta_joana' then 'resposta_definitiva' end," "'natureza', case e.tipo when 'resposta_joana' then 'trecho' end," $T54 $D/testes/v55.test.mjs   # v5.5: reapontada
muta S165 $S "'definitiva', case e.tipo when 'resposta_joana' then true end," "'definitiva', case e.tipo when 'resposta_joana' then false end," $T54   # v5.5: reapontada
muta S166 $S "else case when rc.confirmado_em is not null then 'recebida_tecnicamente' else 'enviada' end end" "else 'enviada' end" $T54
muta S167 $S "  update estudio_joana.recebimento set confirmado_em = coalesce(p_quando, clock_timestamp()), confirmacao_origem" "  perform estudio_joana._evento(rc.protocolo, 'recebimento_confirmado', 'sistema', 'estudio', 'Confirmação automática.', '{}'::jsonb, 'rc:' || rc.evento, p_quando);
  update estudio_joana.recebimento set confirmado_em = coalesce(p_quando, clock_timestamp()), confirmacao_origem" $T54 $D/testes/v55.test.mjs $TR $TV   # v5.5: a confirmação volta a virar evento
muta S168 $S "if coalesce((caixa->>'entregues_sem_tratamento_ha_mais_de_30_min')::int, 0) > 0 then" "if false then" $T54
muta S169 $S "if coalesce((caixa->>'para_escalar')::int, 0) > 0 then" "if false then" $T54
muta S170 $S "if coalesce((sess->>'na_fila_ha_mais_de_30_min')::int, 0) > 0 then" "if false then" $T54
muta J69 adaptador/canal-joana-d4.mjs "definitiva: e.tipo === \"resposta_joana\" });" "definitiva: true });" $T54
muta J70 rota/estudio-joana.ts "if (sessoes && resto[1] === \"mensagens\" && typeof corpo.texto === \"string\" && RE_LINHA_SESSAO.test(corpo.texto)) {" "if (false) {" $T54
muta J71 rota/estudio-joana.ts "if (!c || c.status !== 200) return daBanco(c);
        const { status, ...r } = await sessoes.registrarLinha" "const { status, ...r } = await sessoes.registrarLinha" $T54
muta J72 rota/estudio-joana.ts "const porCanal = \"canal-d4:\" + usuario.id;" "const porCanal = \"canal-d4:pessoa\";" $T54
muta J73 rota/estudio-joana.ts "|| (corpo.linha === undefined) === (corpo.evento === undefined)) return resp(422" ") return resp(422" $T54
muta J74 sessoes/sessoes-canal.mjs "status: e.situacao === \"recusada\" ? 422 : 202" "status: 202" $T54
muta J75 sessoes/sessoes-canal.mjs "if (e.situacao === \"enviada\") r.enviadas++;" "if (false) r.enviadas++;" $T54
muta J76 sessoes/sessoes-canal.mjs "if (!/^https:\\/\\/[^/\\s]+(\\/[^\\s]*)?\$/.test(String(base || \"\")) && " "if (false && " $T54
muta J77 sessoes/sessoes-canal.mjs "if (r.corpo.formato !== FORMATO || " "if (" $T54
muta J78 sessoes/sessoes-canal.mjs "if (!v.ok) return { status: 422, erro: \"sessão fora do contrato \" + FORMATO, erros: v.erros };
    return registrarEvento" "return registrarEvento" $T54
muta J80 recebimento/recebedor-joana.mjs "if (recuperar) {" "if (false) {" $T54
muta J81 recebimento/recebedor-joana.mjs "r.itens.filter((i) => i.escalar)" "r.itens.filter((i) => true)" $T54
muta J82 recebimento/recebedor-joana.mjs "max_recuperacoes: recuperar.max_recuperacoes ?? 3" "max_recuperacoes: 20" $T54
# ---- v5.5: ajuste prioritário da Joana (confirmação só interna, texto sem registro, anexo por mensagem, Joana integral do D1, nenhuma perdida/duplicada)
T55=$D/testes/v55.test.mjs
controle C07 sql/d4_joana_estudio.sql "-- v5.5 · item 2: o que a JOANA escreve" "-- v5.5 · item 2: o que a Joana escreve" $T55
muta S171 $S "'motor_recusado','recebimento_confirmado') \$\$;" "'motor_recusado') \$\$;" $T55
muta S172 $S "     or new.confirmacao_origem is distinct from old.confirmacao_origem) then" ") then" $T55
muta S173 $S "confirmacao_origem = case when p_quando is null then 'manual' else 'v0.2' end" "confirmacao_origem = 'manual'" $T55 $TV
muta S174 $S "(ENTREGA|PARECER|SESS" "(XENTREGA|PARECER|SESS" $T55
muta S175 $S "'[ \t]*\(?DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'g')," "'[ \t]*\(?NUNCA-[0-9]{8}\)?', '', 'g')," $T55
muta S176 $S "([0-9a-f]{64}|[0-9a-f]{40}|evt_" "([0-9a-f]{64}|evt_" $T55
muta S177 $S "|[a-z]{3}-[0-9a-f]{24})\M" ")\M" $T55
muta S178 $S "), ''), 'Mensagem registrada.') \$\$;" "), ''), '') \$\$;" $T55
muta S179 $S "'texto', case when integral then e.texto when" "'texto', case when false then e.texto when" $T55
muta S180 $S "when e.autor = 'joana' then estudio_joana._texto_sem_registro(e.texto) else e.texto end" "else e.texto end" $T55
muta S181 $S "when e.tipo = 'encaminhado' then 'Pedido encaminhado à equipe.'" "when false then ''" $T55
muta S182 $S "when 'entrega' then 'Entrega registrada. Confira e, se precisar, peça correção.'" "when 'entrega' then 'Entrega registrada (versão ' || left(e.dados->>'commit', 7) || '). Confira e, se precisar, peça correção.'" $T55 $D/testes/terceira.test.mjs
muta S183 $S "(a.seq_evento = e.seq or exists" "(a.seq_evento = e.seq or false and exists" $T55
muta S184 $S "  select p_protocolo, x->>'sha256', p_seq from jsonb_array_elements(coalesce(a, '[]'::jsonb)) x
  on conflict do nothing \$\$;" "  select p_protocolo, x->>'sha256', p_seq from jsonb_array_elements(coalesce(a, '[]'::jsonb)) x where false
  on conflict do nothing \$\$;" $T55
muta S185 $S "where v.protocolo = pd.protocolo and v.seq_evento = estudio_joana.eventos.seq), '{}')) then" "where false), coalesce((select array_agg(distinct jx->>'sha256' order by jx->>'sha256') from jsonb_array_elements(coalesce(p->'anexos', '[]'::jsonb)) jx), '{}'))) then" $T55
muta S186 $S "case when new.dados ? 'responde_a' then evento = (new.dados->>'responde_a')::bigint else disponivel_em <= new.origem_em end" "true" $T55
# C-3c (22/12): resposta vinculada encerra SÓ a mensagem dela — volta ao "fio até ela" (v5.5), a "tudo antes da resposta" e a "nada"
muta S197 $S "then evento = (new.dados->>'responde_a')::bigint else" "then evento <= (new.dados->>'responde_a')::bigint else" $T55
muta S198 $S "then evento = (new.dados->>'responde_a')::bigint else" "then true else" $T55
muta S199 $S "then evento = (new.dados->>'responde_a')::bigint else" "then false else" $T55
muta S200 $S "then evento = (new.dados->>'responde_a')::bigint else" "then evento >= (new.dados->>'responde_a')::bigint else" $T55
muta S187 $S "else disponivel_em <= new.origem_em end" "else true end" $T55
muta S188 $S "where c.protocolo = \$1 and c.lease_ate > clock_timestamp() and" "where c.protocolo = \$1 and" $T55
muta S189 $S "and c.concluida_em is null and c.devolvida_em is null" "and c.concluida_em is null" $T55
muta S190 $S "and 'jin-' || left(encode(sha256(convert_to(c.protocolo || '|' || c.seq_origem, 'UTF8')), 'hex'), 24) = \$2" "" $T55
muta S191 $S "if p ? 'responde_a' and p->>'responde_a' is distinct from s::text then" "if false then" $T55
muta S192 $S "      p := p || jsonb_build_object('responde_a', s);" "" $T55
muta S193 $S "if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'" "if false and coalesce(p->>'avulsa', '') <> 'true'" $T55
muta S194 $S "and coalesce(p->>'avulsa', '') <> 'true'" "and true" $T55
muta S195 $S "select coalesce((select rc.situacao <> 'pendente' from" "select coalesce((select true from" $T55
muta S196 $S "and not exists (select 1 from estudio_joana.recebimento where protocolo = pd.protocolo and exige_resposta and situacao = 'pendente') then" "then" $T55
# J67/J68 da v5.4 (o recebimento técnico como 'sistema' no adaptador) deixaram de existir: o adaptador só PULA recebimento_confirmado, e
# tirar esse salto é EQUIVALENTE (o evento antigo é de autor 'sistema', que a linha seguinte já pula, e a rota não o manda mais: S171).
echo "== mutações: $mortas mortas, $vivas vivas"
