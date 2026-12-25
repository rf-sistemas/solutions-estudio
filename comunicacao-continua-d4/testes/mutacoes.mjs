// Defeitos plantados: cada um troca um trecho do canal_continuo.sql e TEM de derrubar algum caso. Uso: node mutacoes.mjs <pasta de saída>
import { readFileSync, writeFileSync } from "node:fs";
const s = readFileSync(new URL("../sql/canal_continuo.sql", import.meta.url), "utf8"), out = process.argv[2];
const M = [
  ["m01 instala ligado", "ligado boolean not null default false", "ligado boolean not null default true"],
  ["m02 sem trava entre ciclos", "if not pg_try_advisory_xact_lock(hashtext('prova_eventos.canal')) then return jsonb_build_object('envios', lista); end if;", ""],
  ["m03 não sincroniza a conversa", "perform estudio_joana._sincronizar_novidades();", ""],
  ["m04 espera a trava sem limite", "perform set_config('lock_timeout', '500ms', true);", ""],
  ["m05 não adota avisos do v0.2 (e colide)", "where v.event_id like 'evt_est_%' and v.criado_em", "where false and v.criado_em"],
  ["m06 continua tentando o que já foi respondido", "and v.entregue_em is null and v.tentativas < 5 and rc.situacao <> 'pendente'", "and false"],
  ["m07 avisa mensagem já respondida", "where rc.situacao = 'pendente' and rc.exige_resposta and rc.disponivel_em >= c.desde", "where rc.exige_resposta and rc.disponivel_em >= c.desde"],
  ["m08 ignora o início", "rc.disponivel_em >= c.desde and rc", "rc"],
  ["m09 ignora a confirmação da Joana", "and v.confirmado_em is not null)", "and false)"],
  ["m10 sem limite por ciclo", "exit when jsonb_array_length(lista) >= c.lote;", ""],
  ["m11 ignora a Joana integral", "continue when cuida;", ""],
  ["m12 lembrete sem espera", "clock_timestamp() < ult + c.esperas[num]", "false"],
  ["m13 lembretes sem fim", "num > cardinality(c.esperas) or", "false or"],
  ["m14 sem lembretes", "continue when num > cardinality(c.esperas) or", "continue when true or"],
  ["m15 login desativado recebe", "l.ativo and l.papel = 'joana'", "true"],
  ["m16 assinatura vencida recebe", "and s.refresh_before > now()\n         order by", "\n         order by"],
  ["m17 não prefere quem já está tentando", "not in (410, 413) then 0 else 2 end", "not in (410, 413) then 2 else 2 end"],
  ["m18 pedido perdido não é refeito", "(e.tentativas = 0 and k.pedido_em", "(false and k.pedido_em"],
  ["m19 pedido refeito a cada ciclo", "k.pedido_em + make_interval(mins => least(power(2, least(k.pedidos, 6)), 60)::int) < clock_timestamp()", "true"],
  ["m20 esgotado não volta sozinho", "or k.pedido_em + interval '1 hour' < clock_timestamp()", ""],
  ["m21 refazer a assinatura não reabre", "a.verificada_em > k.pedido_em or", "false or"],
  ["m22 outro eventId para o 1º aviso", "eid := 'evt_est_' || substr(encode(sha256(convert_to(a.id || '|' || m.protocolo", "eid := 'evt_est_' || substr(encode(sha256(convert_to('x' || a.id || '|' || m.protocolo"],
  ["m23 aviso trocado continua na antiga", "x.event_id <> eid and v.entregue_em is null and v.tentativas < 5", "false"],
  ["m24 falha derruba o ciclo", "return public.prova_eventos('emitir_estudio', '{}'::jsonb);\n    end;", "raise;\n    end;"],
  ["m25 erro registrado a cada ciclo", "and r.em > now() - interval '1 hour'", "and false"],
  ["m26 correção não pode ser lida", "''mensagem_solicitante'', ''correcao_solicitada'')']]", "''mensagem_solicitante'')']]"],
  ["m27 tipo fora do contrato do evento", "case when m.tipo = 'pedido' then 'pedido' else 'mensagem_solicitante' end", "m.tipo"],
  ["m28 função exposta", "revoke all on function public.prova_eventos_canal(text, jsonb) from public, anon, authenticated, service_role;", ""],
  ["m29 religar muda o início", "coalesce((p->>'desde')::timestamptz, desde, now()", "coalesce((p->>'desde')::timestamptz, now()"],
  ["m30 token não muda no pedido refeito", "update prova_eventos.envios set token_sha = encode(sha256(convert_to(tok, 'utf8')), 'hex') where id = e.id;", ""],
  ["m31 lembrete em cima de quem está tratando", "or m.reservado_ate > clock_timestamp()", ""],
];
const SO = new RegExp(process.env.SO || ".");
for (const [nome, de, para] of M) { if (s.split(de).length !== 2) { console.error("trecho não é único: " + nome); process.exit(1); } if (!SO.test(nome)) continue; writeFileSync(`${out}/${nome.slice(0, 3)}.sql`, s.replace(de, () => para)); writeFileSync(`${out}/${nome.slice(0, 3)}.nome`, nome); }
