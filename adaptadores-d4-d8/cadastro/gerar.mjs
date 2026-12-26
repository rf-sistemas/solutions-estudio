// D7 · gera, a partir do Registro de Agentes, o cadastro que falta no HML para D4 a D8. Só escreve arquivos; não fala com banco nenhum.
// Uso: node gerar.mjs <pasta registro-agentes> <custodia/chaves-ordens.json> <pasta de saída> [decisao.json]
// Tudo nasce DESLIGADO: emissor sem token e inativo, canal inativo, política bloqueada, perfil inativo. Ligar é um arquivo por agente, separado.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL, fileURLToPath } from "node:url";
import { D4_D8, perfilDe, sqlPerfis } from "../../acionamento-d4/nucleo/perfis.mjs";
const [reg, chaves, saida, dec] = process.argv.slice(2), AQUI = path.dirname(fileURLToPath(import.meta.url)), le = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const R = await import(pathToFileURL(path.resolve(reg, "registro-core.mjs")).href), decisao = le(dec ?? path.join(AQUI, "decisao-proposta.json")), COMMIT = process.env.D7_REGISTRO ?? "b53edd6";
const TETO = { teto_24h: 24, max_janela: 12 }, TIPOS = ["executar", "revisar", "informar", "parar"];   // auditar é só do D3
// Horário: o da decisão, se houver; senão o do Registro. 00:00 a 24:00 = dia inteiro. Outro horário vai para o banco como está.
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/, inteiro = (h) => h.de === "00:00" && h.ate === "24:00";
const horarioDe = (id, a, d) => {
  const h = d?.horario; if (!h) { const { janela, motivo } = R.janelaD4(a); if (!janela) throw new Error(`${id}: ${motivo}`); return janela; }
  const dias = [...(h.dias ?? [])].sort();
  if (!dias.length || new Set(dias).size !== dias.length || dias.some((x) => !Number.isInteger(x) || x < 1 || x > 7)) throw new Error(`${id}: dias de 1 (segunda) a 7 (domingo), sem repetir`);
  if (!inteiro(h) && !(HORA.test(h.de) && HORA.test(h.ate) && h.de !== h.ate)) throw new Error(`${id}: horário inválido (${h.de} a ${h.ate}); dia inteiro é 00:00 a 24:00`);
  return { dias, de: h.de, ate: h.ate };
};
const ags = D4_D8.map((id) => {
  const a = le(path.join(reg, "agentes", id + ".json")), d = decisao.agentes[id], n = id.slice(-1);
  if (!d) throw new Error(`${id}: sem decisão`); const janela = horarioDe(id, a, d);
  if (!d.tipos.length || d.tipos.some((t) => !TIPOS.includes(t))) throw new Error(`${id}: tipo de ordem não previsto`);
  for (const k of Object.keys(TETO)) if (!(Number.isInteger(d[k]) && d[k] >= 1 && d[k] <= TETO[k])) throw new Error(`${id}: ${k} fora de 1 a ${TETO[k]}`);
  if (d.max_janela > d.teto_24h) throw new Error(`${id}: max_janela acima do teto das 24 h`);
  const ent = a.operacao.ramos.entrega; if (d.tipos.includes("executar") && !ent) throw new Error(`${id}: o Registro não dá ramo de entrega; não pode executar`);
  return { id, n, a, d, janela, entrega: ent ? { ramo: ent.replace("{ordem}", ""), repositorios: a.operacao.ramos.repositorios_entrega } : null };
});
const j = (o) => `$d7$${JSON.stringify(o)}$d7$`, ids = ags.map((x) => `'${x.id}'`).join(",");
const politica = (x, bloqueado) => ({ teto_24h: x.d.teto_24h, max_janela: x.d.max_janela, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado, ...(bloqueado ? { motivo: "cadastrado e desligado: espera a ativação do Renato" } : {}) });
const perfil = (x, ativo) => ({ ...perfilDe({ ...x.a, ordens: { tipos: x.d.tipos } }, inteiro(x.janela) ? { ...x.janela, ate: "00:00" } : x.janela, COMMIT), hora_fim: x.janela.ate, ativo });   // o perfis.mjs do D4 não conhece 24:00
const cab = `-- GERADO por adaptadores-d4-d8/cadastro/gerar.mjs a partir do Registro ${COMMIT}. PROPOSTA, NÃO APLICADA. Não editar à mão.\n`;
const grava = (n, t) => { const f = path.join(saida, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };

grava("cadastro.sql", cab + `-- Depois de acionamento-d4/sql/d4_acionamento.sql. O emissor tem o id do agente porque o selo da ponte leva esse nome (como o dev1-claude).
begin;
do $$ begin
  if to_regclass('pts_hml.d4_ac_perfis') is null then raise exception 'PARAR: falta d4_acionamento.sql'; end if;
  if exists (select 1 from pts_hml.canais where agente in (${ids})) or exists (select 1 from pts_hml.agentes where id in (${ids})) or exists (select 1 from pts_hml.emissores where id in (${ids}) or agentes && array[${ids}])
    or exists (select 1 from pts_hml.d4_ac_perfis) then raise exception 'PARAR: já existe cadastro de D4 a D8'; end if;
  if (select valor ?| array[${ids}] from pts_hml.config where chave = 'central_politica') then raise exception 'PARAR: já existe política de D4 a D8'; end if;
end $$;
` + ags.map((x) => `insert into pts_hml.emissores (id, nome, agentes, projetos, ativo) values ('${x.id}', '${x.a.apelido} pela ponte v2 (homologação)', array['${x.id}'], array['teste'], false);
insert into pts_hml.agentes (id, emissor, modo) values ('${x.id}', '${x.id}', 'manual');
insert into pts_hml.canais (agente, tipo, emissor, intervalo_min, limite_dia, ativo, obs) values ('${x.id}', 'claude_code_api', '${x.id}', ${x.a.limites.intervalo_min}, ${x.d.teto_24h}, false, 'D7: cadastrado desligado');`).join("\n")
  + `\nupdate pts_hml.config set valor = valor || ${j(Object.fromEntries(ags.map((x) => [x.id, politica(x, true)])))}::jsonb where chave = 'central_politica';\n` + sqlPerfis(ags.map((x) => perfil(x, false))) + "\ncommit;\n");
grava("cadastro_volta.sql", cab + `-- Só desfaz cadastro que nunca foi usado. Depois da primeira ordem, a volta é desativar-dN.sql: o histórico não se apaga.
begin;
do $$ begin
  if exists (select 1 from pts_hml.ordens where para in (${ids})) or exists (select 1 from pts_hml.acionamentos_central where agente in (${ids})) then raise exception 'PARAR: já há ordem de D4 a D8; use desativar-dN.sql'; end if;
end $$;
delete from pts_hml.d4_ac_perfis where agente in (${ids});
update pts_hml.config set valor = valor - array[${ids}] where chave = 'central_politica';
delete from pts_hml.canais where agente in (${ids});
delete from pts_hml.agentes where id in (${ids});
delete from pts_hml.chaves where emissor in (${ids});
delete from pts_hml.emissores where id in (${ids});
commit;
`);
for (const x of ags) {
  grava(`limites-d${x.n}.sql`, cab + `-- Muda SÓ os limites e o horário do ${x.a.apelido}, depois de cadastrado. Não liga nem desliga nada. Para voltar: gerar de novo com os números anteriores.
begin;
do $$ begin
  if not exists (select 1 from pts_hml.d4_ac_perfis where agente = '${x.id}') then raise exception 'PARAR: falta cadastro.sql'; end if;
  if exists (select 1 from pts_hml.janelas where encerrada_em is null and agentes ? '${x.id}') then raise exception 'PARAR: há janela aberta com o ${x.a.apelido}; o teto assinado seria outro. Encerre antes'; end if;
end $$;
update pts_hml.config set valor = jsonb_set(valor, '{${x.id}}', (valor->'${x.id}') || '{"teto_24h": ${x.d.teto_24h}, "max_janela": ${x.d.max_janela}}'::jsonb) where chave = 'central_politica' and valor ? '${x.id}';
update pts_hml.canais set limite_dia = ${x.d.teto_24h} where agente = '${x.id}';
update pts_hml.d4_ac_perfis set dias = '{${x.janela.dias}}', hora_ini = '${x.janela.de}', hora_fim = '${x.janela.ate}', atualizado_em = now() where agente = '${x.id}';
commit;
`);
  grava(`ativar-d${x.n}.sql`, cab + `-- Liga SÓ o ${x.a.apelido}. O canal continua desligado: quem o liga é a JANELA/2 assinada pelo Renato.
begin;
do $$ begin
  if not exists (select 1 from pts_hml.emissores where id = '${x.id}' and token_sha256 is not null) then raise exception 'PARAR: ${x.a.apelido} ainda não tem credencial cadastrada'; end if;
  if not exists (select 1 from pts_hml.d4_ac_perfis where agente = '${x.id}') then raise exception 'PARAR: falta cadastro.sql'; end if;
end $$;
update pts_hml.emissores set ativo = true where id = '${x.id}';
update pts_hml.config set valor = valor || ${j({ [x.id]: politica(x, false) })}::jsonb where chave = 'central_politica';
update pts_hml.d4_ac_perfis set ativo = true, atualizado_em = now() where agente = '${x.id}';
commit;
`);
  grava(`desativar-d${x.n}.sql`, cab + `-- Desliga SÓ o ${x.a.apelido}, na hora: nada novo é acionado nem recebido, e a sessão em curso perde o acesso (o emissor é desligado).
-- Ordem em curso volta à fila depois de 30 min sem sinal e espera; se vencer, vira impedimento. Para deixar a sessão terminar, use a op "pausar".
begin;
update pts_hml.d4_ac_perfis set ativo = false, atualizado_em = now() where agente = '${x.id}';
update pts_hml.config set valor = valor || ${j({ [x.id]: politica(x, true) })}::jsonb where chave = 'central_politica';
update pts_hml.canais set ativo = false where agente = '${x.id}';
update pts_hml.emissores set ativo = false where id = '${x.id}';
commit;
`);
  grava(`credencial-d${x.n}.sql`, cab + `-- Só o RESUMO do token entra no banco; o token e a chave de selo ficam nos segredos do GitHub e da função (PTS_HMAC_DEV${x.n}).
-- Trocar TOKEN_SHA256 pelo valor da parte pública que o Renato mandar (credencial.html). O emissor continua desligado.
begin;
do $$ begin if 'TOKEN_SHA256' !~ '^[0-9a-f]{64}$' then raise exception 'PARAR: falta o resumo do token do ${x.a.apelido}'; end if; end $$;
update pts_hml.emissores set token_sha256 = 'TOKEN_SHA256' where id = '${x.id}' and not ativo;
insert into pts_hml.chaves (emissor, chave_id, vault_nome, origem, env_nome) values ('${x.id}', 'k1', 'sem-cofre-d${x.n}', 'env', 'PTS_HMAC_DEV${x.n}')
  on conflict (emissor, chave_id) do update set origem = excluded.origem, env_nome = excluded.env_nome;
commit;
`);
  grava(`identidades/d${x.n}-rotina.json`, JSON.stringify({ agente: x.id, identidade: `d${x.n}-rotina`, assinatura_ed25519: null, cifra_x25519: null, segredos: `PTS_DEV${x.n}`, impressao: null,
    obs: "MODELO sem chave. As chaves públicas entram depois de geradas no aparelho do Renato; ativa só depois da auditoria do D3.", entrega: x.entrega, pedido_cifrado_obrigatorio: true, ativa: false }, null, 1) + "\n");
}
// Registro: o mesmo horário no formato dele, para a versão nova. Dia inteiro vira duas faixas (o Registro não aceita 24:00). Ampliar horário exige a passkey do Renato.
grava("registro-horarios.proposta.json", JSON.stringify(Object.fromEntries(ags.map((x) => [x.id, { fuso: "America/Bahia", janelas: inteiro(x.janela)
  ? [{ dias: x.janela.dias, de: "00:00", ate: "12:00" }, { dias: x.janela.dias, de: "12:00", ate: "00:00" }] : [x.janela], excecoes: x.d.horario ? [] : x.a.operacao.horarios.excecoes, fonte: "PROPOSTA D7, ordem do Renato de 25/12/2026" }])), null, 1) + "\n");
// delegação: o arquivo de hoje, sem a assinatura, só com os destinos novos. O que a Joana já pode com D1, D2 e D3 não muda.
const { autorizacao: _, ...arq } = le(chaves), J = arq.delegacoes.joana;
if (ags.some((x) => J.para.includes(x.id))) throw new Error("a delegação vigente já tem D4 a D8");
J.para = [...J.para, ...ags.map((x) => x.id)]; J.tipos_por_agente = { ...J.tipos_por_agente, ...Object.fromEntries(ags.map((x) => [x.id, J.tipos.filter((t) => x.d.tipos.includes(t))])) };
grava("chaves-ordens.proposta.json", JSON.stringify(arq, null, 1) + "\n");
console.log(JSON.stringify({ registro: COMMIT, aprovado: decisao.aprovado, avisos: ags.filter((x) => !x.d.horario).flatMap((x) => (x.a.operacao.horarios.excecoes ?? []).map((e) => `${x.a.apelido}: exceção ${e.data} (${e.motivo}) não existe no perfil do banco; use pausar`)) }, null, 1));
