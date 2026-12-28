#!/bin/bash
# [SO='^VJ-06'] Defeitos plantados: cada um tem de ser pego pelo teste indicado
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; J=$X/j; mkdir -p "$J"
# tipo ~ teste ~ trecho ~ troca
cat > "$J/lista" <<'L'
js~01~try { await porta("anotar"); } catch { try~try { } catch { try
js~02~i.slice(0, k) + t + i.slice(k)~i + t
js~02~ Não espere a outra ponta,~
js~12~.catch(() => null)~
js~12~catch { try { await porta("anotar"); } catch (e)~catch { try { } catch (e)
js~12~erro_anotar: String(e?.message || e).slice(0, 200) })); }~x: 1 })); throw e; }
sql~01~id > visto~id > 999999
sql~01~not p_segue or length(btrim(p_texto)) >= 80~true
sql~04~where not exists (select 1 from pts_hml.tarefas where id = v)~where false
sql~05~and ponta = 'chatgpt' and sha256 = h) then return~and false) then return
sql~05~if p->>'outro_assunto' is distinct from 'true' then~if false then
sql~05~  perform pg_advisory_xact_lock(hashtextextended('joana_memoria.vinculo', 0));~~  loop c := 'ASS-'~  perform pg_sleep(0.5); loop c := 'ASS-'
sql~05~ order by id desc limit 1) = h then~ order by id desc limit 1) = 'x' then
sql~06~r.nota < 0.6 or~
sql~06~elsif n > 1 then return null;~elsif n > 1 then return c;
sql~06~and x.seq = (select max(e.seq)~and x.seq <= (select max(e.seq)
sql~07~where r.situacao = 'aberto' order by r.id desc limit p_max~where true order by r.id desc limit p_max
sql~07~sit := case when p->>'encerrar' = 'true' then~sit := case when false then
sql~08~'projeto:' || projeto from assuntos~'projeto:x' || projeto from assuntos
sql~09~if not _isol_titular(pd.solicitante) then~if false then
sql~10~and a.ativo and a.papel = 'joana')~and a.papel = 'joana')
sql~10~and a.ativo and a.papel = 'joana')~and a.ativo)
sql~10~revoke all on function public.joana_vinculo(text, jsonb) from public, anon, authenticated;~
sql~10~create trigger assuntos_imutaveis~-- create trigger
sql~10~create trigger assunto_registros_imutaveis~-- create trigger
sql~11~  if _vinc_sensivel(concat_ws~  if false and _vinc_sensivel(concat_ws
sql~12~if not _vinc_ligado() then return jsonb_build_object('status', 200, 'ligado', false); end if;~
sql~12~if not _vinc_ligado() then return jsonb_build_object('status', 503~if false then return jsonb_build_object('status', 503
sql~04~o.estado not in ('concluida', 'cancelada', 'impedida', 'recusada', 'vencida')~o.estado not in ('concluida', 'vencida')
sql~04~o.estado not in ('concluida', 'cancelada', 'impedida', 'recusada', 'vencida')~o.estado not in ('cancelada', 'impedida', 'recusada', 'vencida')
sql~04~when d.estado = 'pendente' and d.expira_em < now() then 'vencida'~when false then 'vencida'
sql~07~when p->>'reabrir' = 'true' then 'aberto' else coalesce(_vinc_situacao(cod), 'aberto') end;   -- registrar~else 'aberto' end;   -- registrar
sql~11~      if _vinc_sensivel(ev.texto) then~      if false then
js~18~ && t.length + 1 <= resta - 200~~t.length + 1 > resta~false
sql~15~if cod is null then cod := _vinc_novo(tit, lower(x.projeto), 'estudio'); end if;~continue when cod is null;
sql~15~on conflict (protocolo, seq, assunto) do nothing returning id into n;~on conflict (protocolo, seq, assunto) do nothing returning id into n; if n is null then raise exception 'x'; end if;
sql~15~select r.assunto into cod from assunto_registros r where r.missao = x.missao or x.intencao = any (r.intencoes) order by r.id limit 1;~cod := null;~coalesce(cod, _vinc_mesmo(tit, x.projeto))~cod
sql~16~coalesce(cod, _vinc_mesmo(tit, x.projeto))~cod
sql~16~{0,40}ass-\d' then~{0,40}zzz' then
sql~17~select unnest(tarefas) id from assunto_registros where assunto = p_codigo union~select unnest(tarefas) id from assunto_registros where assunto = p_codigo union select e.tarefa from assunto_registros r join estudio_joana.encaminhamentos e on e.protocolo = r.protocolo where r.assunto = p_codigo union
sql~17~coalesce(cod, _vinc_mesmo(tit, x.projeto))~coalesce(cod, _vinc_do_texto(pd.protocolo, ev.seq, ev.texto, true))
js~18~export const LIMITE = 8000;~export const LIMITE = 80000;
sql~18~|| '… [cortado]'~
sql~18~where z.n = 1 or z.soma <= p_total~where true
js~18~if (faltou) por(~if (false) por(
sql~19~else coalesce(_vinc_situacao(cod), 'aberto') end;   -- perguntar~else 'aberto' end;   -- perguntar
sql~19~if exists (select 1 from regexp_split_to_table(resto,~if false and exists (select 1 from regexp_split_to_table(resto,
sql~19~'\?' then return null~'\?zz' then return null
js~19~else if (v.comando === "nao_claro")~else if (false)
sql~20~'ultimas', (select~'ultimasx', (select
sql~20~order by o.que, o.id desc) u~order by o.que, o.id desc limit 1) u
sql~20~order by o.que, o.id desc) u~order by o.que, o.id) u
sql~20~a.detalhe is not null and not _vinc_sensivel(a.detalhe)~a.detalhe is not null
sql~20~left join lateral (select (o->>'codigo')~left join lateral (select null || (o->>'codigo')
js~20~if (u.length) por(~if (false) por(
sql~21~if _vinc_documento(t) then return true; end if;~
sql~21~if ok then return true; end if;~
sql~21~if s % 10 = 0 then return true; end if;~
sql~21~if s % 10 = 0 then~if true then
sql~21~\w{2,}[aeiu][dt][oa]s?~zz
sql~21~[0-9a-fA-F]{40}|[0-9a-fA-F]{7,12}~[0-9a-fA-F]{7}
sql~21~[0-9a-fA-F]{64}|[0-9a-fA-F]{40}|~
sql~21~'\m(TSK|ORD|ASS|DEM|MIS)-\d{8}-[0-9A-Z]{4,8}\M'~'zzz'
sql~21~ (texto não copiado: parece haver dado sensível).';~' || ev.texto;
js~22~"Registrado no ChatGPT como decisão" : "Decisão"~"Decidido" : "Decidido"
js~22~Antes de agir por causa disso, confirme com ele numa pergunta só~Siga
sql~23~pen::text, reg::text, tar::text~pen::text, tar::text
sql~25~(m.seq < ev.seq and m.em >= ev.em~(false
sql~25~ union select coalesce(e.intencao, e.intencao_historica) from assunto_registros r join missao_etapas e on e.missao = r.missao where r.assunto = p_codigo~
sql~26~(z.l <@ z.k or z.k <@ z.l) and~
sql~26~a.projeto = lower(p_projeto)~true
sql~26~having count(*) = 1~
sql~27~ev.seq = (select min(s.seq)~ev.seq >= (select min(s.seq)
sql~27~          and ev.seq = (select min(s.seq) from~          and 0 < (select min(s.seq) from
L
cat > "$J/p.mjs" <<'P'
import fs from "node:fs"; const [de, para, i] = process.argv.slice(2), l = fs.readFileSync(process.env.J + "/lista", "utf8").split("\n")[i].split("~"), t = fs.readFileSync(de, "utf8"); if (t.split(l[2]).length < 2) { console.error("ÂNCORA AUSENTE " + l[2]); process.exit(1); } let r = t.replaceAll(l[2], () => l[3] ?? ""); if (l[4]) { if (!r.includes(l[4])) process.exit(1); r = r.replaceAll(l[4], () => l[5]); } fs.writeFileSync(para, r);
P
export J; um() { local i=$1 tipo=$2 t=$3 F=$FUNCAO M=vj; if [ $tipo = js ]; then cp -r "$BX/f-vinc" "$J/f$i"; node "$J/p.mjs" "$DJ/funcao/vinculo.mjs" "$J/f$i/vinculo.mjs" $i || { echo "ERRO $((i+1))"; return; }; F=file://$J/f$i/
  else node "$J/p.mjs" "$DJ/sql/vinculo.sql" "$J/s$i.sql" $i || { echo "ERRO $((i+1))"; return; }; chmod a+r "$J/s$i.sql"; M=vm$i; { flock 9; $PSQL -q -c "create database ${M}o template cj"; $PSQL -1 -d ${M}o -q -v ON_ERROR_STOP=1 -f "$J/s$i.sql" > /dev/null && $PSQL -q -c "create database $M template ${M}o" && $PSQL -q -d $M -f "$X/vinc/ligar.sql" || { echo "ERRO $((i+1)) instalação"; return; }; } 9> "$J/trava"; fi
  FUNCAO=$F MOLDE_CJ=$M VOFF=$([ $tipo = js ] && echo vj_off || echo ${M}o) node --test --experimental-strip-types --no-warnings --test-name-pattern="^VJ-$t" "$DJ/testes/vinculo.test.mjs" > "$J/o$i" 2>&1 && echo "ESCAPOU $((i+1)) (VJ-$t)" || { grep -qE "AssertionError|Missing expected|erro_plantado|fora|perdida|TypeError|error: .x.$" "$J/o$i" && echo "pego $((i+1)) (VJ-$t)" || { echo "ERRO $((i+1)) (VJ-$t)"; grep -m3 -iE "error" "$J/o$i"; }; }; }
chmod 755 "$J"; i=0; while IFS='~' read -r tipo t _; do if [[ VJ-$t =~ ${SO:-.} ]]; then um $i $tipo $t & fi; i=$((i+1)); while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n; done; done < "$J/lista"; wait
