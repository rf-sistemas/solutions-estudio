// D8 · defeitos plantados numa cópia: cada um tem de derrubar o caso indicado. Uso interno de mutacoes.sh: node mutacoes.mjs <pasta>
import fs from "node:fs"; const A = "alertas-vigia-d8/", dir = process.argv[2], S = "sql/avisos_vigia.sql", E = "edge/nucleo.ts";
const M = [
  ["AV-01", S, "elsif p_etapa > e.etapa then", "elsif false then", "etapa nova não avisa"],
  ["AV-02", S, "= e.alvo::bigint) then return 'credencial renovada", "= e.alvo::bigint) and false then return 'credencial renovada", "credencial renovada continua aberta"],
  ["AV-03", S, "return query select 'recuperacao', 1", "return query select 'recuperacao:' || chave, 1", "um aviso por hora de falha"],
  ["AV-04", S, "< now() - interval '6 minutes'", "< now() + interval '1 hour'", "acusa a vigia sem tolerância"],
  ["AV-05", S, "e.ciente_joana is null and e.assunto <> 'sem_tratamento'", "e.ciente_joana is null", "cobra a Joana de novo"],
  ["AV-06", S, "* 100 < 60 *", "* 100 < 70 *", "sem folga no conector"],
  ["AV-07", S, "or e.ciente_renato is not null or e.etapa <> m.etapa", "", "não confere de novo antes de tocar"],
  ["AV-07", S, "return 'outra janela está aberta'", "return null", "avisa janela já resolvida"],
  ["AV-08", S, "ultimo_em = clock_timestamp(), ciente_renato = null, ciente_joana = null", "ultimo_em = clock_timestamp()", "ciente antigo cala o aviso pior"],
  ["AV-08", S, "p.ciente_joana is null and x.confirmado_em is not null", "false", "ignora a confirmação da Joana"],
  ["AV-09", S, "and etapa = (p->>'etapa')::int and resolvido_em", "and resolvido_em", "ciente vale para etapa não vista"],
  ["AV-10", S, "then 1 else 0 end $$;", "then 0 else 0 end $$;", "sem lembrete"],
  ["AV-11", S, "v.tentativas = 0 and m.pedido_em", "false and m.pedido_em", "pedido perdido não volta (Joana)"],
  ["AV-12", S, "(v.tentativas >= 5 or v.status_http in (410, 413))", "false", "desiste depois das 5 tentativas"],
  ["AV-14", S, "x.tentativas between 1 and 4 and x.criado_em", "false and x.criado_em", "não olha o envio em andamento"],
  ["AV-15", S, "if st in (404, 410) then", "if false then", "insiste em aparelho cancelado"],
  ["AV-16", S, "if m.entregue_em is not null then return jsonb_build_object('status', 409); end if;", "", "entrega duas vezes o mesmo envio"],
  ["AV-17", S, "exception when others then erros := erros || jsonb_build_object('joana', sqlstate); end;", "end;", "falha da Joana derruba o tablet"],
  ["AV-18", S, "and lower(u.email) = lower(pts_hml.cfg('humanos_email')->>'renato.couto')", "", "qualquer operador lê"],
  ["AV-19", E, 'u.hostname === "fcm.googleapis.com"', 'u.hostname.startsWith("fcm.googleapis.com")', "destino parecido passa na borda"],
  ["AV-24", S, "return query select 'ordens_vencendo', 1, false", "return query select 'ordens_vencendo', 1, true", "ordem vencendo toca com som"],
  ["AV-25", S, "return query select 'ordens_vencendo', 1", "return query select 'outro:' || chave, 1", "um aviso por ordem"],
  ["AV-26", S, "select coalesce(max(p.etapa), 0) + case", "select 1 + 0 * case", "ordem que entra depois fica calada"],
  ["AV-26", S, "o.id = al.ordem and o.estado in ('recebida', 'em_execucao') and o.expira_em > now()", "o.id = al.ordem", "ordem já concluída toca de novo"],
  ["AV-27", S, " or (e.assunto = 'ordens_vencendo' and not exists (select 1 from vigia_d8.vencendo(e.id)))", "", "não confere a ordem antes de tocar"],
  ["AV-28", S, "('recebida', 'em_execucao') and o.expira_em > now() order by", "('recebida', 'em_execucao') order by", "aviso continua depois do vencimento"],
  ["AV-29", S, "o.estado in ('recebida', 'em_execucao') and o.expira_em > now() order by", "true order by", "ordem impedida continua avisando"],
  ["AV-21", S, "case when e.agente ~ '^(dev1-claude|desenvolvedor-[2-8])$' then e.agente end", "e.agente", "texto livre no agente"],
];
const so = process.argv[3] ? new RegExp(process.argv[3]) : /./;   // só os defeitos dos casos pedidos
M.filter((m) => so.test(m[0])).forEach(([caso, arq, de, para, nome], i) => { const t = fs.readFileSync(A + arq, "utf8"); if (t.split(de).length !== 2) throw new Error("âncora: " + nome); const d = `${dir}/m${i}`; fs.mkdirSync(d); fs.copyFileSync(A + S, d + "/a.sql"); fs.copyFileSync(A + E, d + "/n.ts"); fs.writeFileSync(d + (arq === S ? "/a.sql" : "/n.ts"), t.replace(de, () => para)); fs.writeFileSync(d + "/caso", caso); fs.writeFileSync(d + "/nome", nome); });
