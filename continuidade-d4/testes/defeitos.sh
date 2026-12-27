#!/bin/bash
# [SO='^PV-18'] Defeitos plantados: cada um tem de ser pego pelo teste indicado. Tudo numa bancada só
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; n=0; J=$X/j; mkdir -p "$J"
# tipo ~ teste ~ trecho ~ troca
cat > "$J/lista" <<'L'
js~01~+ "\n\n" + textoContinuidade(cont)~
js~03~...(cont.projetos || [])~
js~12~? dep.rpc(fn, { op, p: { ...q, consulta: cont.anterior } }).catch(() => null) : null~? null : null
js~10~while (n && !MARCA.startsWith(guarda.slice(-n))) n--;~n = 0;
js~10~s.visivel.trim().length < 3~false
js~06~&& !INCERTA.test(p)~
js~06~&& !COMANDO.test(p)~
js~13~try { return await f(); } catch { return await f(); }~return await f();
js~13~else aviso = "Memória: não consegui registrar agora a proposta desta mensagem; ela NÃO está na memória.";~
js~08~|| !c.titular~
sql~03~s.situacao = 'ativa' and s.escopo not in~s.situacao <> 'x' and s.escopo not in
sql~04~  if ja is not null then return~  if false then return
sql~04~cardinality(m.nl) >= 2 and m.i~false and m.i
sql~04~      select s.id into n from joana_memoria._cont_parecida(txt) s where s.igual;~
sql~05~and m.g = joana_memoria._cont_nega(m.texto)~
sql~05~>= 0.8 and m.g~>= 0.2 and m.g
sql~05~m.i = cardinality(m.nl) and m.i /~m.i /
sql~07~or position(_norm(tre) in _norm(regexp_replace(ev.texto, '\s+', ' ', 'g'))) = 0~
sql~07~then txt := tre; end if;~then null; end if;
sql~07~then fora := fora || jsonb_build_object('motivo', 'dado_sensivel'); continue;~then null;
sql~08~or pd.solicitante::text <> titular~
sql~14~from public, anon, authenticated', f.s)~from anon', f.s)
sql~03~where d.origem = 'joana' and~where false and
sql~16~where y.soma <= 6000~where true
sql~16~when f.autor = 'joana' then 220 else 420 end~when f.autor = 'joana' then 9999 else 9999 end
js~PV-17~    if (fn === "joana_integral_painel" ||~    if (fn === "x" ||
iso~PV-0[13]~if p_fonte = 'conversa' then return _isol_conversa(q, split_part(p_ref, '#', 1)); end if;~if p_fonte = 'conversa' then return true; end if;
iso~PV-02~  if d = q then return~  if _isol_titular(q) or d = q then return
iso~PV-08~_isol_titular(q) or estudio_joana._membro(pj, q, 'ver') is null~true
iso~PV-0[14]~  if quem is null then return jsonb_build_object('status', 403~  if false then return jsonb_build_object('status', 403
iso~PV-04~m.ativo and~
iso~PV-04~ and m.papel in ('joana', 'renato')~
iso~PV-04~if a is not null and b is not null and a <> b then return null; end if;~
iso~PV-04~if not joana_memoria._isol_registro(quem, r.fonte~if false and not joana_memoria._isol_registro(quem, r.fonte
iso~PV-13~(p_situacao = 'ativa' or _isol_titular(q)) and~
iso~PV-13~(s.situacao = 'ativa' or joana_memoria._isol_titular(quem)) and ~
iso~PV-13~ and joana_memoria._isol_memoria(quem, s.escopo)", 2]~", 2]
iso~PV-13~, 'demanda:' || pd.protocolo) and joana_memoria._isol_memoria(pd.solicitante, s.escopo)~, 'demanda:' || pd.protocolo)
iso~PV-13~  if n > 0 then return ok; end if; return _isol_do_titular~  return _isol_do_titular
iso~PV-01~if not joana_memoria._isol_titular(joana_memoria._isol_quem(p)) then return case~if false then return case
iso~PV-02~status <> 'concluida' and joana_memoria._isol_demanda(current_setting('joana_memoria.isol_quem')::uuid, id, projeto) order~status <> 'concluida' order
iso~PV-02~e.por = 'joana' and joana_memoria._isol_demanda((joana_memoria.cfg('renato_uid') #>> '{}')::uuid, d.id, d.projeto) and~e.por = 'joana' and
iso~PV-02~where joana_memoria._isol_memoria(joana_memoria._isol_quem(p), s.escopo) and s.situacao = 'ativa'~where s.situacao = 'ativa'
iso~PV-05~order by a.id desc limit 1), false)~order by a.id limit 1), false)
iso~PV-05~a.dono = p_dono and a.alcance = p_alcance~a.dono = p_dono
iso~PV-06~and solicitante = eu) then~) then
iso~PV-06~elsif not _isol_titular(eu) then~elsif false then
iso~PV-06~before update or delete on joana_memoria.autorizacoes~before delete on joana_memoria.autorizacoes
iso~PV-10~like '%joana_memoria._isol_%' then continue; end if;   -- já~like '%nunca%' then continue; end if;   -- já
iso~PV-12~if n <> (t->>2)::int then~if false then
iso~PV-11~union select n.nome from n where not n.trava~union select n.nome from n where false
iso~PV-18~  return pj is not null and estudio_joana._membro(pj, q, 'ver') is null; end $$;~  return true; end $$;
iso~PV-18~then return exists (select 1 from estudio_joana.acessos a where~then return true or exists (select 1 from estudio_joana.acessos a where
iso~PV-18~if _isol_registrada(eu, quem, alc) = (op~if _isol_autorizado(eu, quem, alc) = (op
iso~PV-18~  if _isol_titular(q) then return true; end if;~
L
cat > "$J/p.mjs" <<'P'
import fs from "node:fs"; const [de, para, i] = process.argv.slice(2), l = fs.readFileSync(process.env.J + "/lista", "utf8").split("\n")[i].split("~"), t = fs.readFileSync(de, "utf8"); if (t.split(l[2]).length < 2) { console.error("ÂNCORA AUSENTE " + l[2]); process.exit(1); } fs.writeFileSync(para, t.replace(l[2], () => l[3] || ""));
P
export J; um() { local i=$1 tipo=$2 t=$3 F=$FUNCAO M=cj; if [ $tipo = js ]; then cp -r "$BX/f-cont" "$J/f$i"; node "$J/p.mjs" "$CD/funcao/continuidade.mjs" "$J/f$i/continuidade.mjs" $i || { echo "ERRO $i"; return; }; F=file://$J/f$i/
  elif [ $tipo = iso ]; then node "$J/p.mjs" "$CD/sql/isolamento.sql" "$J/s$i.sql" $i || { echo "ERRO $i"; return; }; chmod -R a+rX "$X"; M=cjm$i; $PSQL -q -c "create database $M template cj_sem" && $PSQL -1 -d $M -q -v ON_ERROR_STOP=1 -f "$J/s$i.sql" > "$J/i$i" 2>&1 || { grep -q PARAR "$J/i$i" && echo "pego $((i+1)) ($t) na instalação" || { echo "ERRO $((i+1)) ($t) instalação"; tail -2 "$J/i$i"; }; return; }
  else node "$J/p.mjs" "$CD/sql/continuidade.sql" "$J/s$i.sql" $i || { echo "ERRO $i"; return; }; chmod -R a+rX "$X"; M=cjm$i; $PSQL -q -c "create database $M template cj0" && $PSQL -1 -d $M -q -v ON_ERROR_STOP=1 -f "$J/s$i.sql" > /dev/null && $PSQL -q -d $M -f "$X/cont/ligar.sql" || { echo "ERRO $i instalação"; return; }; fi
  local A=continuidade; case $t in PV*) A=isolamento; [ $tipo = iso ] && cp "$J/s$i.sql" "$J/iso$i.sql";; *) t=CJ-$t;; esac; FUNCAO=$F MOLDE_CJ=$M ISO=${tipo/iso/$J/s$i.sql} node --test --experimental-strip-types --no-warnings --test-name-pattern="^$t" "$CQ/$A.test.mjs" > "$J/o$i" 2>&1 && echo "ESCAPOU $((i+1)) ($t)" || { grep -qE "AssertionError|duplicate key|Missing expected" "$J/o$i" && echo "pego $((i+1)) ($t)" || { echo "ERRO $((i+1)) ($t)"; grep -m3 -iE "error" "$J/o$i"; }; }; }
i=0; while IFS='~' read -r tipo t _; do [[ $t =~ ${SO:-.} ]] || { i=$((i+1)); continue; }; if [ $tipo = js ]; then um $i $tipo $t & else um $i $tipo $t & sleep 0.3; fi; i=$((i+1)); [ $((i % 4)) = 0 ] && wait; done < "$J/lista"; wait
