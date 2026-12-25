-- OD 013 · item 8 — procedimento (dados, homologação): cadastra o AGENTE REAL DE PROGRAMAÇÃO "dev1-claude" (Desenvolvedor 1,
-- Claude, na sessão já existente — sem API paga e sem contratação) e cria a 1ª tarefa real de programação no projeto "teste".
-- Credencial própria gerada DENTRO do banco (token e chave HMAC no Vault; na tabela só o SHA-256 do token). Fica fora da ORDEM.txt
-- (é dado, não estrutura). Executor dev1-claude × revisor revisor-auto (emissores diferentes, R-PTS-02). Agente em modo "manual":
-- o motor não empurra nada; o agente lê a própria caixa pelo pts-hml. Credencial vence em 30 dias.
do $$
declare tok text; k text;
begin
  if not exists (select 1 from pts_hml.emissores where id = 'dev1-claude') then
    tok := 'hml_dev1_claude_' || encode(extensions.gen_random_bytes(32),'hex');
    k := encode(extensions.gen_random_bytes(32),'hex');
    perform vault.create_secret(tok, 'pts_hml_token:dev1-claude', 'Agente real de programação dev1-claude (OD 013) — só projeto teste');
    perform vault.create_secret(k, 'pts_hml_hmac:dev1-claude:k1', 'Chave HMAC do agente dev1-claude (OD 013)');
    insert into pts_hml.emissores (id, nome, token_sha256, ativo, agentes, projetos, pode_humano, pode_orquestrar, expira_em)
      values ('dev1-claude', 'Desenvolvedor 1 (Claude) — agente real de programação (OD 013)', encode(extensions.digest(tok,'sha256'),'hex'), true,
              array['dev1-claude'], array['teste'], false, false, now() + interval '30 days');
    insert into pts_hml.chaves (emissor, chave_id, vault_nome, ativa) values ('dev1-claude', 'k1', 'pts_hml_hmac:dev1-claude:k1', true);
  end if;
end $$;
insert into pts_hml.agentes (id, emissor, modo, endpoint, ativo, prazo_aceite_min, prazo_execucao_min, max_acionamentos, obs) values
 ('dev1-claude','dev1-claude','manual','-',true,240,480,3,'OD 013: Desenvolvedor 1 (Claude) programando pelo PTS; lê a caixa e entrega código com testes')
on conflict (id) do nothing;
select pts_hml.criar_tarefa('solutions-estudio', 'od013-dev1-cnpj-1', '{"protocolo":"PTS/1.2","tarefa":{"id":"TSK-20261213-DEV101","pai":null,"demanda":null,"titulo":"Utilitário de CNPJ (numérico e alfanumérico) para o ecossistema","descricao":"Criar cnpj.ts (TypeScript, sem dependências) com limparCnpj, calcularDigitos, validarCnpj e formatarCnpj, aceitando o CNPJ alfanumérico da IN RFB nº 2.229/2024 (letras A–Z nas 12 primeiras posições, valor = código ASCII − 48, DV numérico). Entregar com testes automatizados (deno test) cobrindo o CNPJ da RF, o exemplo clássico, o exemplo alfanumérico da Receita e os casos inválidos.\n\nCritérios de aceite:\n- contem: export function validarCnpj\n- contem: export function formatarCnpj\n- contem: export function calcularDigitos\n- contem: charCodeAt(0) - 48\n- nao_contem: eval(\n- linhas_max: 80\n","tipo":"desenvolvimento","criada_em":"2026-12-13T05:00:00Z","prazo":null,"chave_idempotencia":"od013-dev1-cnpj-1"},"projeto":{"id":"teste","codigo":"SOL","ambiente":"homologacao","dados_sensiveis":false},"autoria":{"autor":{"tipo":"humano","id":"joana","papel":"operador"},"agente_responsavel":{"tipo":"agente","id":"dev1-claude","papel":"desenvolvedor"},"revisor":{"tipo":"agente","id":"revisor-auto","papel":"revisor"}},"execucao":{"camada":"externa","provedor":"anthropic","modelo":"claude-opus-5-5","versao_modelo":null,"onde":"nuvem-terceiro","iniciada_em":null,"concluida_em":null,"tentativas":0,"substituiu":null,"processamento":"externo","modelos":[]},"complexidade":{"nivel":2,"peso":2,"risco":"baixo","justificativa":"utilitário novo, isolado, sem dados sensíveis, só homologação"},"versao":{"revisao":1},"permissoes":{"nivel":"executar_rascunho","concedida_por":"renato.couto","expira_em":"2026-12-20T00:00:00Z","escopo":["projeto:teste"]},"status":{"atual":"atribuida","historico":[{"seq":1,"estado":"criada","em":"2026-12-13T05:00:00Z","por":"joana"},{"seq":2,"estado":"atribuida","em":"2026-12-13T05:00:00Z","por":"orquestrador"}]},"custo":{"usd":0,"brl":0},"evidencias":[],"testes":{"resultado":"nao_executado"},"decisao":{"resultado":"pendente","por":null,"em":null,"motivo":null}}'::jsonb, '54cab0402dc6ce0344b3542701e33103d7a8b73f4a5e298c18753b8a09162327');
