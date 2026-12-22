// D4 · SOL20-BOTAO-01 — perfil de acionamento a partir do Registro de Agentes (D7). O Registro é a fonte: nada é ampliado aqui.
export const D4_D8 = ["desenvolvedor-4", "desenvolvedor-5", "desenvolvedor-6", "desenvolvedor-7", "desenvolvedor-8"];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
/**
 * @param {any} a        cadastro REGISTRO-AGENTES/2
 * @param {{ dias:number[], de:string, ate:string }|undefined} janela  janela individual (o Registro ainda não tem o campo); ausente = fechada
 */
export function perfilDe(a, janela, commit) {
  if (!D4_D8.includes(a?.id)) throw new Error("perfil só para D4 a D8");
  if (janela && !(HORA.test(janela.de) && HORA.test(janela.ate) && Array.isArray(janela.dias) && janela.dias.every((d) => Number.isInteger(d) && d >= 1 && d <= 7))) throw new Error("janela individual inválida: " + a.id);
  return { agente: a.id, apelido: a.apelido, papel: a.papel, tipos: a.ordens?.tipos ?? [],   // "previstos" não vale como permissão
    dias: janela?.dias ?? [], hora_ini: janela?.de ?? "00:00", hora_fim: janela?.ate ?? "00:00", registro_commit: commit,
    ativo: a.situacao === "ativo" && a.limites?.bloqueado === false };
}
export const sqlPerfis = (perfis) => `insert into pts_hml.d4_ac_perfis (agente, apelido, papel, tipos, dias, hora_ini, hora_fim, ativo, registro_commit)
  select x.agente, x.apelido, x.papel, x.tipos, x.dias, x.hora_ini, x.hora_fim, x.ativo, x.registro_commit
  from jsonb_to_recordset($d4$${JSON.stringify(perfis)}$d4$::jsonb) x(agente text, apelido text, papel text, tipos text[], dias int[], hora_ini time, hora_fim time, ativo boolean, registro_commit text)
  on conflict (agente) do update set apelido = excluded.apelido, papel = excluded.papel, tipos = excluded.tipos, dias = excluded.dias, hora_ini = excluded.hora_ini,
    hora_fim = excluded.hora_fim, ativo = excluded.ativo, registro_commit = excluded.registro_commit, atualizado_em = now();`;
