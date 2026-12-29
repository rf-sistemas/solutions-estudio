// D7 · adaptador da supervisão do D6 (claude/d6-supervisao-v30, a241888 em diante; para a ce5a445, usar o f010491). Só instala, liga, chama a rotina e traduz o que ela gravou. Nenhuma regra nasce aqui.
import { execFileSync } from "node:child_process"; import assert from "node:assert/strict"; import { L, R } from "./apoio-continuidade.mjs";
const [cmd, ...arg] = process.env.PSQL.split(" "), DIR = process.env.D6_SQL, SEG = "5e".repeat(32);
const arq = (l, f, antes = []) => execFileSync(cmd, [...arg, "-d", l.db, "-qtA", "-v", "ON_ERROR_STOP=1", ...antes.flatMap((a) => ["-c", a]), "-f", `${DIR}/${f}.sql`], { encoding: "utf8", stdio: "pipe" });
export async function instalar(l) { arq(l, "supervisao"); }
export async function ligar(l) { arq(l, "ligar", ["set supervisao.modo = 'agir'"]); }
export async function desligar(l) { arq(l, "desligar"); }
/** o agendador do D6 roda a cada 2 min; a rotina põe o chamado na fila do pg_net e a função real o atende */
export async function minuto(l, { m }) { if (m % 2) return; await l.json("select joana_memoria.supervisao_rodada()"); await entregar(l); }
export async function entregar(l) { const n = await l.json("with u as (update net.fila set feito = true where not feito and body->>'rodada' = 'supervisao' returning id) select count(*) from u");
  for (let i = 0; i < n; i++) assert.equal((await R.http(l.b, { rodada: "supervisao" }, SEG)).status, 202); }
/** Tradução:
 *  sem_sessao -> sessao_nao_iniciada · sessao_parada e sessao_calada -> agente_parado, ou sessao_nao_iniciada se a sessão nunca abriu · outra causa -> "outro:<causa>"
 *  investigação = a ordem emitida a outro agente ou, se ninguém podia investigar, o informe mandado à Joana. Atraso de recebimento não existe na solução: não há o que traduzir
 *  situacao() é uma lista calculada na leitura, sem registro nem aviso: não conta como ocorrência */
export const leitura = (l) => l.json(`with abriu as (select ordem, bool_or(fase in ('sessao_iniciada', 'execucao')) s from pts_hml.ordem_atividade group by ordem)
  select coalesce(jsonb_agg(x), '[]') from (select 's' || s.id id, s.ordem_id ordem,
      case when s.causa = 'sem_sessao' or s.causa in ('sessao_parada', 'sessao_calada') and not coalesce(a.s, false) then 'sessao_nao_iniciada' when s.causa in ('sessao_parada', 'sessao_calada') then 'agente_parado' else 'outro:' || s.causa end tipo,
      case when s.estado in ('recuperada', 'encerrada') then s.atualizado_em end encerrado_em, case when s.investigacao_ordem is not null then jsonb_build_object('tabela', 'ordens', 'id', s.investigacao_ordem, 'destino', s.investigador) else s.informe end investigacao, s.estado, s.codigo
    from joana_memoria.supervisao s left join abriu a on a.ordem = s.ordem) x`);
export { L };
